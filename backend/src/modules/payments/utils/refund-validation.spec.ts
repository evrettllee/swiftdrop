import {
  PAYMENT_REFUND_STATUS,
  PAYMENT_REFUND_STATUS_VALUES,
} from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import {
  PAYMENT_REFUND_BASE_RETRY_MS,
  PAYMENT_REFUND_MAX_RETRY_MS,
  REFUND_FAILURE_CODES,
} from '../constants/payments.constants';
import type { GatewayRefund, RefundEvent } from '../types/payments.types';
import {
  computeRefundNextRetryAt,
  selectExistingRefund,
  shouldIgnoreStaleWebhook,
  validateRefundForPayment,
} from './refund-validation';

const PAYMENT = {
  amountUsd: '3.04',
  stripePaymentId: 'pi_1',
  stripeRefundId: null,
};

function refund(overrides: Partial<GatewayRefund> = {}): GatewayRefund {
  return {
    refundId: 're_1',
    paymentRef: 'pi_1',
    amountMinor: 304,
    currency: 'usd',
    status: PAYMENT_REFUND_STATUS.SUCCEEDED,
    createdAt: new Date('2026-12-10T10:00:00Z'),
    failureReason: null,
    pendingReason: null,
    nextActionType: null,
    ...overrides,
  };
}

function webhook(status: GatewayRefund['status'], atSeconds: number): RefundEvent {
  return {
    type: 'refund',
    eventType: 'refund.updated',
    eventCreatedAt: new Date(atSeconds * 1000),
    refund: refund({ status }),
  };
}

describe('validateRefundForPayment', () => {
  it('should accept an exact full usd refund on the expected PaymentIntent', () => {
    expect(validateRefundForPayment(PAYMENT, refund())).toEqual({ ok: true, refund: refund() });
  });

  it('should reject partial, excess, wrong currency, wrong PaymentIntent, and conflicting refund ids', () => {
    expect(validateRefundForPayment(PAYMENT, refund({ amountMinor: 150 }))).toMatchObject({
      ok: false,
      code: REFUND_FAILURE_CODES.PARTIAL_REFUND,
    });
    expect(validateRefundForPayment(PAYMENT, refund({ amountMinor: 400 }))).toMatchObject({
      ok: false,
      code: REFUND_FAILURE_CODES.AMOUNT_MISMATCH,
    });
    expect(validateRefundForPayment(PAYMENT, refund({ currency: 'eur' }))).toMatchObject({
      ok: false,
      code: REFUND_FAILURE_CODES.CURRENCY_MISMATCH,
    });
    expect(validateRefundForPayment(PAYMENT, refund({ paymentRef: 'pi_other' }))).toMatchObject({
      ok: false,
      code: REFUND_FAILURE_CODES.PAYMENT_INTENT_MISMATCH,
    });
    expect(
      validateRefundForPayment({ ...PAYMENT, stripeRefundId: 're_existing' }, refund()),
    ).toMatchObject({
      ok: false,
      code: REFUND_FAILURE_CODES.CONFLICTING_REFUND_ID,
    });
  });
});

describe('selectExistingRefund', () => {
  it('should distinguish zero, single valid, invalid, and multiple provider refunds', () => {
    expect(selectExistingRefund(PAYMENT, [])).toEqual({ kind: 'none' });
    expect(selectExistingRefund(PAYMENT, [refund()])).toEqual({ kind: 'found', refund: refund() });
    expect(selectExistingRefund(PAYMENT, [refund({ amountMinor: 100 })])).toMatchObject({
      kind: 'discrepancy',
      code: REFUND_FAILURE_CODES.PARTIAL_REFUND,
    });
    expect(selectExistingRefund(PAYMENT, [refund(), refund({ refundId: 're_2' })])).toMatchObject({
      kind: 'discrepancy',
      code: REFUND_FAILURE_CODES.UNEXPECTED_EXISTING_REFUNDS,
    });
  });
});

describe('computeRefundNextRetryAt', () => {
  it('should double backoff from 5m and cap at 60m', () => {
    const now = new Date('2026-12-10T10:00:00Z');

    expect(computeRefundNextRetryAt(1, now).getTime() - now.getTime()).toBe(
      PAYMENT_REFUND_BASE_RETRY_MS,
    );
    expect(computeRefundNextRetryAt(2, now).getTime() - now.getTime()).toBe(
      PAYMENT_REFUND_BASE_RETRY_MS * 2,
    );
    expect(computeRefundNextRetryAt(10, now).getTime() - now.getTime()).toBe(
      PAYMENT_REFUND_MAX_RETRY_MS,
    );
  });
});

describe('shouldIgnoreStaleWebhook', () => {
  it.each(PAYMENT_REFUND_STATUS_VALUES)(
    'should ignore duplicate terminal status %s when matching',
    (status) => {
      const isTerminal = status === 'succeeded' || status === 'failed' || status === 'canceled';
      const payment = {
        status: status === 'succeeded' ? PAYMENT_STATUS.REFUNDED : PAYMENT_STATUS.PAID,
        refundStatus: status,
        refundEventAt: new Date('2026-12-10T10:00:00Z'),
      };
      const event = webhook(status, Date.parse('2026-12-10T10:00:05Z') / 1000);

      expect(shouldIgnoreStaleWebhook(payment, event)).toBe(isTerminal ? 'ignore' : 'apply');
    },
  );

  it('should handle delayed non-terminal, same-second, conflicting terminal, and out-of-order failure webhooks', () => {
    const paidPend = {
      status: PAYMENT_STATUS.PAID,
      refundStatus: 'pending',
      refundEventAt: new Date(10_000),
    } as const;
    expect(
      shouldIgnoreStaleWebhook(
        {
          status: PAYMENT_STATUS.REFUNDED,
          refundStatus: 'succeeded',
          refundEventAt: new Date(5000),
        },
        webhook('pending', 10),
      ),
    ).toBe('ignore');
    expect(shouldIgnoreStaleWebhook(paidPend, webhook('requires_action', 5))).toBe('ignore');
    expect(shouldIgnoreStaleWebhook(paidPend, webhook('requires_action', 10))).toBe('ambiguous');
    expect(
      shouldIgnoreStaleWebhook(
        { status: PAYMENT_STATUS.PAID, refundStatus: 'failed', refundEventAt: new Date(10_000) },
        webhook('succeeded', 15),
      ),
    ).toBe('ambiguous');
    expect(shouldIgnoreStaleWebhook(paidPend, webhook('failed', 5))).toBe('ambiguous');
  });
});
