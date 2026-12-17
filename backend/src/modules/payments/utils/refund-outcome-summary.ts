import {
  PAYMENT_REFUND_STATUS,
  type PaymentRefundStatus,
} from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS, type PaymentStatus } from '@/common/enums/payment-status.enum';
import { ORDER_REFUND } from '../constants/payments.constants';
import type { OrderRefund, RefundProcessingOutcome } from '../types/payments.types';

export function summarizeOrderRefundOutcomes(
  outcomes: readonly RefundProcessingOutcome[],
): OrderRefund {
  if (outcomes.includes('failed')) {
    return ORDER_REFUND.FAILED;
  }

  if (outcomes.includes('requires_action')) {
    return ORDER_REFUND.REQUIRES_ACTION;
  }

  if (outcomes.includes('pending')) {
    return ORDER_REFUND.PENDING;
  }

  return outcomes.includes('refunded') ? ORDER_REFUND.REFUNDED : ORDER_REFUND.NONE;
}

export function mergeOrderRefunds(a: OrderRefund, b: OrderRefund): OrderRefund {
  const priority: readonly OrderRefund[] = [
    ORDER_REFUND.FAILED,
    ORDER_REFUND.REQUIRES_ACTION,
    ORDER_REFUND.PENDING,
    ORDER_REFUND.REFUNDED,
    ORDER_REFUND.NONE,
  ];

  return priority.find((status) => status === a || status === b) ?? ORDER_REFUND.NONE;
}

type BlockedCheckRow = {
  status: PaymentStatus;
  refundStatus: PaymentRefundStatus | null;
  refundRequiresReview: boolean;
  refundEventAt: Date | null;
  refundLastCheckedAt: Date | null;
};

export function resolveBlockedRefundOutcome(
  current: BlockedCheckRow | null | undefined,
  incomingStatus: PaymentRefundStatus | null,
  eventCreatedAt?: Date,
  expectedClaimAt?: Date,
): RefundProcessingOutcome | null {
  if (!current) {
    return 'skipped';
  }

  if (
    expectedClaimAt !== undefined &&
    current.refundLastCheckedAt?.getTime() !== expectedClaimAt.getTime()
  ) {
    return 'skipped';
  }

  const isTerminalFailure =
    incomingStatus === PAYMENT_REFUND_STATUS.FAILED ||
    incomingStatus === PAYMENT_REFUND_STATUS.CANCELED;

  if (current.status === PAYMENT_STATUS.REFUNDED) {
    return isTerminalFailure ? null : 'refunded';
  }

  if (current.status !== PAYMENT_STATUS.PAID) {
    return 'skipped';
  }

  if (
    current.refundRequiresReview ||
    current.refundStatus === PAYMENT_REFUND_STATUS.FAILED ||
    current.refundStatus === PAYMENT_REFUND_STATUS.CANCELED
  ) {
    return 'failed';
  }

  if (
    !isTerminalFailure &&
    incomingStatus !== PAYMENT_REFUND_STATUS.SUCCEEDED &&
    eventCreatedAt &&
    current.refundEventAt &&
    eventCreatedAt < current.refundEventAt
  ) {
    return current.refundStatus === PAYMENT_REFUND_STATUS.REQUIRES_ACTION
      ? 'requires_action'
      : 'pending';
  }

  return null;
}
