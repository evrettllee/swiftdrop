import { and, eq, isNull, notInArray, or } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { ORDER_STATUS, type OrderStatus } from '@/common/enums/order-status.enum';
import {
  PAYMENT_REFUND_STATUS,
  type PaymentRefundStatus,
} from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS, type PaymentStatus } from '@/common/enums/payment-status.enum';
import type { Database, Transaction } from '@/database/database.module';
import { orders, payments } from '@/database/schema';
import { REFUND_FAILURE_CODES } from '../constants/payments.constants';

const RELEASABLE_STATUSES: readonly OrderStatus[] = [ORDER_STATUS.CANCELLED, ORDER_STATUS.REJECTED];
const ACTIVE_REFUND_WAIT: readonly PaymentRefundStatus[] = [
  PAYMENT_REFUND_STATUS.PENDING,
  PAYMENT_REFUND_STATUS.REQUIRES_ACTION,
];
const TERMINAL_REFUND_STATUSES: readonly PaymentRefundStatus[] = [
  PAYMENT_REFUND_STATUS.SUCCEEDED,
  PAYMENT_REFUND_STATUS.FAILED,
  PAYMENT_REFUND_STATUS.CANCELED,
];

export function isReleasableAmbiguousHold(
  row: {
    status: PaymentStatus;
    refundStatus: PaymentRefundStatus | null;
    refundRequiresReview: boolean;
    refundFailureCode: string | null;
  },
  orderStatus: OrderStatus,
): boolean {
  return (
    row.status === PAYMENT_STATUS.PAID &&
    row.refundRequiresReview &&
    row.refundFailureCode === REFUND_FAILURE_CODES.AMBIGUOUS_SETTLEMENT &&
    RELEASABLE_STATUSES.includes(orderStatus) &&
    (row.refundStatus === null || ACTIVE_REFUND_WAIT.includes(row.refundStatus))
  );
}

export function buildClaimPatch(leaseUntil: Date, claimAt: Date, releaseAmbiguous: boolean) {
  return {
    refundNextRetryAt: leaseUntil,
    refundLastCheckedAt: claimAt,
    ...(releaseAmbiguous
      ? {
          refundRequiresReview: false,
          refundFailureCode: null,
          refundFailureMessage: null,
        }
      : {}),
  };
}

export async function releaseAmbiguousSettlementHolds(
  executor: Database | Transaction,
  orderId: number,
): Promise<void> {
  const [order] = await executor
    .select({ status: orders.status })
    .from(orders)
    .where(eq(orders.orderId, orderId))
    .limit(SINGLE_ROW_LIMIT);

  if (!order || !RELEASABLE_STATUSES.includes(order.status)) {
    return;
  }

  await executor
    .update(payments)
    .set({
      refundRequiresReview: false,
      refundFailureCode: null,
      refundFailureMessage: null,
    })
    .where(
      and(
        eq(payments.orderId, orderId),
        eq(payments.status, PAYMENT_STATUS.PAID),
        eq(payments.refundRequiresReview, true),
        eq(payments.refundFailureCode, REFUND_FAILURE_CODES.AMBIGUOUS_SETTLEMENT),
        or(
          isNull(payments.refundStatus),
          notInArray(payments.refundStatus, [...TERMINAL_REFUND_STATUSES]),
        ),
      ),
    );
}
