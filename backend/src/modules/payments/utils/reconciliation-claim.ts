import { and, asc, eq, ne } from 'drizzle-orm';
import { ROW_LOCK_UPDATE, SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { ORDER_STATUS, type OrderStatus } from '@/common/enums/order-status.enum';
import {
  PAYMENT_REFUND_STATUS,
  type PaymentRefundStatus,
} from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS, type PaymentStatus } from '@/common/enums/payment-status.enum';
import type { Database, Transaction } from '@/database/database.module';
import { orders, payments } from '@/database/schema';
import { PAYMENT_RECONCILIATION_CLAIM_LEASE_MS } from '../constants/payments.constants';
import type { ClaimedReconcileCandidate } from './reconciliation-queries';

const ACTIVE_WAIT: readonly PaymentRefundStatus[] = [
  PAYMENT_REFUND_STATUS.PENDING,
  PAYMENT_REFUND_STATUS.REQUIRES_ACTION,
];
const RECOVERABLE: readonly OrderStatus[] = [ORDER_STATUS.CANCELLED, ORDER_STATUS.REJECTED];

function isRowEligible(
  row: {
    status: PaymentStatus;
    refundStatus: PaymentRefundStatus | null;
    refundInitiatedAt: Date | null;
    refundNextRetryAt: Date | null;
    refundRequiresReview: boolean;
  },
  orderStatus: OrderStatus,
  isDuplicatePaid: boolean,
  now: Date,
  ignoreRetrySchedule: boolean,
): boolean {
  if (!ignoreRetrySchedule && row.refundNextRetryAt && row.refundNextRetryAt > now) {
    return false;
  }

  if (row.status === PAYMENT_STATUS.PENDING) {
    return orderStatus === ORDER_STATUS.CANCELLED;
  }

  if (row.status !== PAYMENT_STATUS.PAID || row.refundRequiresReview) {
    return false;
  }

  if (row.refundStatus !== null && !ACTIVE_WAIT.includes(row.refundStatus)) {
    return false;
  }

  return (
    RECOVERABLE.includes(orderStatus) ||
    (row.refundStatus !== null && ACTIVE_WAIT.includes(row.refundStatus)) ||
    row.refundInitiatedAt !== null ||
    isDuplicatePaid
  );
}

async function lockClaimContext(tx: Transaction, paymentId: number) {
  const [target] = await tx
    .select({ orderId: payments.orderId })
    .from(payments)
    .where(eq(payments.paymentId, paymentId))
    .limit(SINGLE_ROW_LIMIT);

  if (!target) {
    return null;
  }

  const [order] = await tx
    .select({ orderStatus: orders.status })
    .from(orders)
    .where(eq(orders.orderId, target.orderId))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_UPDATE);

  if (!order) {
    return null;
  }

  const rows = await tx
    .select({
      paymentId: payments.paymentId,
      orderId: payments.orderId,
      amountUsd: payments.amountUsd,
      checkoutSessionId: payments.checkoutSessionId,
      status: payments.status,
      refundStatus: payments.refundStatus,
      refundInitiatedAt: payments.refundInitiatedAt,
      refundLastCheckedAt: payments.refundLastCheckedAt,
      refundNextRetryAt: payments.refundNextRetryAt,
      refundRequiresReview: payments.refundRequiresReview,
    })
    .from(payments)
    .where(and(eq(payments.orderId, target.orderId), ne(payments.status, PAYMENT_STATUS.FAILED)))
    .orderBy(asc(payments.paymentId))
    .for(ROW_LOCK_UPDATE);

  return { orderStatus: order.orderStatus, rows };
}

export async function claimPaymentForReconciliation(
  db: Database,
  paymentId: number,
  options: { now: Date; ignoreRetrySchedule: boolean },
): Promise<ClaimedReconcileCandidate | null> {
  return db.transaction(async (tx) => {
    const context = await lockClaimContext(tx, paymentId);
    const row = context?.rows.find((item) => item.paymentId === paymentId);
    const isDuplicatePaid = Boolean(
      context &&
      row &&
      context.rows.some(
        (item) => item.status === PAYMENT_STATUS.PAID && item.paymentId < row.paymentId,
      ),
    );

    if (
      !context ||
      !row ||
      !isRowEligible(
        row,
        context.orderStatus,
        isDuplicatePaid,
        options.now,
        options.ignoreRetrySchedule,
      )
    ) {
      return null;
    }

    const claimAt =
      row.refundLastCheckedAt && row.refundLastCheckedAt.getTime() >= options.now.getTime()
        ? new Date(row.refundLastCheckedAt.getTime() + 1)
        : options.now;
    const leaseUntil = new Date(options.now.getTime() + PAYMENT_RECONCILIATION_CLAIM_LEASE_MS);

    await tx
      .update(payments)
      .set({ refundNextRetryAt: leaseUntil, refundLastCheckedAt: claimAt })
      .where(eq(payments.paymentId, paymentId));

    return {
      paymentId: row.paymentId,
      orderId: row.orderId,
      amountUsd: row.amountUsd,
      checkoutSessionId: row.checkoutSessionId,
      status: row.status,
      orderStatus: context.orderStatus,
      isDuplicatePaid,
      claimAt,
    };
  });
}
