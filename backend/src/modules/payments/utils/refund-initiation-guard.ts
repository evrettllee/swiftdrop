import { and, eq, inArray, sql } from 'drizzle-orm';
import { ROW_LOCK_UPDATE, SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_REFUND_STATUS } from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import type { Database, Transaction } from '@/database/database.module';
import { orders, payments } from '@/database/schema';

async function isProvenExcessPaidPayment(
  executor: Transaction,
  paymentId: number,
  settledPaymentId: number | null,
): Promise<boolean> {
  if (settledPaymentId === null || paymentId === settledPaymentId) {
    return false;
  }

  const rows = await executor
    .select({ paymentId: payments.paymentId })
    .from(payments)
    .where(
      and(
        eq(payments.paymentId, settledPaymentId),
        inArray(payments.status, [PAYMENT_STATUS.PAID, PAYMENT_STATUS.REFUNDED]),
      ),
    )
    .limit(SINGLE_ROW_LIMIT);

  return rows.length > 0;
}

export type InitiationCheckOptions = {
  expectedClaimAt?: Date;
  requireEligibleForNewRefund?: boolean;
  requireFreshInitiation?: boolean;
};

async function lockInitiationContext(tx: Transaction, paymentId: number) {
  const [target] = await tx
    .select({ orderId: payments.orderId })
    .from(payments)
    .where(eq(payments.paymentId, paymentId))
    .limit(SINGLE_ROW_LIMIT);

  if (!target) {
    return null;
  }

  const [order] = await tx
    .select({ orderStatus: orders.status, settledPaymentId: orders.settledPaymentId })
    .from(orders)
    .where(eq(orders.orderId, target.orderId))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_UPDATE);
  const [payment] = await tx
    .select({
      status: payments.status,
      refundStatus: payments.refundStatus,
      refundRequiresReview: payments.refundRequiresReview,
      refundLastCheckedAt: payments.refundLastCheckedAt,
      refundInitiatedAt: payments.refundInitiatedAt,
    })
    .from(payments)
    .where(eq(payments.paymentId, paymentId))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_UPDATE);

  return order && payment
    ? {
        orderId: target.orderId,
        orderStatus: order.orderStatus,
        settledPaymentId: order.settledPaymentId,
        payment,
      }
    : null;
}

export async function claimRefundInitiationInTx(
  db: Database,
  paymentId: number,
  now: Date,
  options: InitiationCheckOptions,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const context = await lockInitiationContext(tx, paymentId);

    if (
      !context ||
      context.payment.status !== PAYMENT_STATUS.PAID ||
      context.payment.refundRequiresReview ||
      context.payment.refundStatus === PAYMENT_REFUND_STATUS.FAILED ||
      context.payment.refundStatus === PAYMENT_REFUND_STATUS.CANCELED
    ) {
      return false;
    }

    if (options.requireFreshInitiation && context.payment.refundInitiatedAt !== null) {
      return false;
    }

    if (
      options.expectedClaimAt &&
      context.payment.refundLastCheckedAt?.getTime() !== options.expectedClaimAt.getTime()
    ) {
      return false;
    }

    if (
      options.requireEligibleForNewRefund &&
      context.orderStatus !== ORDER_STATUS.CANCELLED &&
      context.orderStatus !== ORDER_STATUS.REJECTED &&
      !(await isProvenExcessPaidPayment(tx, paymentId, context.settledPaymentId))
    ) {
      return false;
    }

    await tx
      .update(payments)
      .set({
        refundInitiatedAt: sql`coalesce(${payments.refundInitiatedAt}, ${now})`,
        refundLastCheckedAt: options.expectedClaimAt ?? now,
      })
      .where(eq(payments.paymentId, paymentId));

    return true;
  });
}
