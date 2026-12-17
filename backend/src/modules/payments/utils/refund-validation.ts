import {
  PAYMENT_REFUND_STATUS,
  type PaymentRefundStatus,
} from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS, type PaymentStatus } from '@/common/enums/payment-status.enum';
import {
  PAYMENT_CURRENCY,
  PAYMENT_REFUND_BASE_RETRY_MS,
  PAYMENT_REFUND_MAX_RETRY_MS,
  REFUND_FAILURE_CODES,
} from '../constants/payments.constants';
import type { GatewayRefund, RefundEvent } from '../types/payments.types';
import { parseMinorAmount } from './payment-amount';

export type RefundValidationTarget = {
  amountUsd: string;
  stripePaymentId: string | null;
  stripeRefundId: string | null;
};

export type RefundValidationResult =
  { ok: true; refund: GatewayRefund } | { ok: false; code: string; message: string };

export type ExistingRefundInspection =
  | { kind: 'none' }
  | { kind: 'found'; refund: GatewayRefund }
  | { kind: 'discrepancy'; code: string; message: string };

export type WebhookOrderDecision = 'ignore' | 'ambiguous' | 'apply';

const TERMINAL_REFUND_STATUSES = new Set<PaymentRefundStatus>([
  PAYMENT_REFUND_STATUS.SUCCEEDED,
  PAYMENT_REFUND_STATUS.FAILED,
  PAYMENT_REFUND_STATUS.CANCELED,
]);

export function validateRefundForPayment(
  payment: RefundValidationTarget,
  refund: GatewayRefund,
): RefundValidationResult {
  if (!refund.refundId) {
    return {
      ok: false,
      code: REFUND_FAILURE_CODES.UNKNOWN_REFUND_STATUS,
      message: 'missing_refund_id',
    };
  }

  if (payment.stripeRefundId !== null && payment.stripeRefundId !== refund.refundId) {
    return {
      ok: false,
      code: REFUND_FAILURE_CODES.CONFLICTING_REFUND_ID,
      message: 'conflicting_refund_id',
    };
  }

  if (!payment.stripePaymentId || refund.paymentRef !== payment.stripePaymentId) {
    return {
      ok: false,
      code: REFUND_FAILURE_CODES.PAYMENT_INTENT_MISMATCH,
      message: 'payment_intent_mismatch',
    };
  }

  if (refund.currency !== PAYMENT_CURRENCY) {
    return {
      ok: false,
      code: REFUND_FAILURE_CODES.CURRENCY_MISMATCH,
      message: `currency_mismatch:${refund.currency ?? 'null'}`,
    };
  }

  const expectedMinor = parseMinorAmount(payment.amountUsd);

  if (refund.amountMinor === null || refund.amountMinor > expectedMinor) {
    return {
      ok: false,
      code: REFUND_FAILURE_CODES.AMOUNT_MISMATCH,
      message: `amount_mismatch:${refund.amountMinor ?? 'null'}:${expectedMinor}`,
    };
  }

  if (refund.amountMinor < expectedMinor) {
    return {
      ok: false,
      code: REFUND_FAILURE_CODES.PARTIAL_REFUND,
      message: `partial_refund:${refund.amountMinor}:${expectedMinor}`,
    };
  }

  return { ok: true, refund };
}

export function selectExistingRefund(
  payment: RefundValidationTarget,
  refunds: readonly GatewayRefund[],
): ExistingRefundInspection {
  if (refunds.length === 0) {
    return { kind: 'none' };
  }

  if (refunds.length > 1) {
    return {
      kind: 'discrepancy',
      code: REFUND_FAILURE_CODES.UNEXPECTED_EXISTING_REFUNDS,
      message: `unexpected_existing_refunds:${refunds.length}`,
    };
  }

  const validation = validateRefundForPayment(payment, refunds[0]);

  return validation.ok
    ? { kind: 'found', refund: validation.refund }
    : { kind: 'discrepancy', code: validation.code, message: validation.message };
}

export function computeRefundNextRetryAt(attemptCount: number, now: Date): Date {
  const factor = Math.pow(2, Math.max(0, attemptCount - 1));
  const delayMs = Math.min(PAYMENT_REFUND_MAX_RETRY_MS, PAYMENT_REFUND_BASE_RETRY_MS * factor);

  return new Date(now.getTime() + delayMs);
}

export function shouldIgnoreStaleWebhook(
  payment: {
    status: PaymentStatus;
    refundStatus: PaymentRefundStatus | null;
    refundEventAt: Date | null;
  },
  event: RefundEvent,
): WebhookOrderDecision {
  const incomingStatus = event.refund.status;
  const isLocalTerminal =
    payment.status === PAYMENT_STATUS.REFUNDED ||
    (payment.refundStatus !== null && TERMINAL_REFUND_STATUSES.has(payment.refundStatus));

  if (isLocalTerminal) {
    if (incomingStatus === payment.refundStatus) {
      return 'ignore';
    }

    if (incomingStatus === null || !TERMINAL_REFUND_STATUSES.has(incomingStatus)) {
      return 'ignore';
    }

    return 'ambiguous';
  }

  if (payment.refundEventAt !== null) {
    const deltaMs = event.eventCreatedAt.getTime() - payment.refundEventAt.getTime();

    if (deltaMs < 0) {
      return incomingStatus !== null && TERMINAL_REFUND_STATUSES.has(incomingStatus)
        ? 'ambiguous'
        : 'ignore';
    }

    if (deltaMs === 0 && payment.refundStatus !== null && payment.refundStatus !== incomingStatus) {
      return 'ambiguous';
    }
  }

  if (
    payment.refundStatus === PAYMENT_REFUND_STATUS.REQUIRES_ACTION &&
    incomingStatus === PAYMENT_REFUND_STATUS.PENDING
  ) {
    return 'ambiguous';
  }

  return 'apply';
}
