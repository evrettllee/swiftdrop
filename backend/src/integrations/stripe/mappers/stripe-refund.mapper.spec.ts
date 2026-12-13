import type Stripe from 'stripe';
import { PAYMENT_REFUND_STATUS } from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_EVENT } from '@/modules/payments/constants/payments.constants';
import { STRIPE_EVENT } from '../constants/stripe.constants';
import { mapStripeEvent } from './stripe-event.mapper';
import { mapStripeRefund } from './stripe-refund.mapper';

function refundEvent(
  type: string,
  refund: Record<string, unknown>,
  created = 1796896800,
): Stripe.Event {
  return { type, created, data: { object: refund } } as unknown as Stripe.Event;
}

const RAW_REFUND = {
  id: 're_test_1',
  payment_intent: 'pi_test_1',
  amount: 304,
  currency: 'USD',
  status: 'pending',
  created: 1796896800,
  failure_reason: null,
  pending_reason: 'processing',
  next_action: { type: 'display_bank_transfer_instructions' },
};

describe('mapStripeRefund and refund webhook mapping', () => {
  it('should map Stripe refund fields into domain GatewayRefund across all statuses', () => {
    expect(mapStripeRefund(RAW_REFUND as never)).toEqual({
      refundId: 're_test_1',
      paymentRef: 'pi_test_1',
      amountMinor: 304,
      currency: 'usd',
      status: PAYMENT_REFUND_STATUS.PENDING,
      createdAt: new Date(1796896800 * 1000),
      failureReason: null,
      pendingReason: 'processing',
      nextActionType: 'display_bank_transfer_instructions',
    });
  });

  it.each([STRIPE_EVENT.REFUND_CREATED, STRIPE_EVENT.REFUND_UPDATED, STRIPE_EVENT.REFUND_FAILED])(
    'should map %s webhook into domain RefundEvent',
    (type) => {
      const mapped = mapStripeEvent(
        refundEvent(type, { ...RAW_REFUND, status: 'failed', failure_reason: 'declined' }),
      );

      expect(mapped).toEqual({
        type: PAYMENT_EVENT.REFUND,
        eventType: type,
        eventCreatedAt: new Date(1796896800 * 1000),
        refund: expect.objectContaining({
          refundId: 're_test_1',
          status: PAYMENT_REFUND_STATUS.FAILED,
          failureReason: 'declined',
        }),
      });
    },
  );

  it('should return null refund status for unrecognised Stripe status and null event without id', () => {
    expect(mapStripeRefund({ ...RAW_REFUND, status: 'future_status' } as never).status).toBeNull();
    expect(
      mapStripeEvent(refundEvent(STRIPE_EVENT.REFUND_UPDATED, { ...RAW_REFUND, id: '' })),
    ).toBeNull();
  });
});
