import { and, asc, eq, ne } from 'drizzle-orm';
import { ROW_LOCK_UPDATE, SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import type { Transaction } from '@/database/database.module';
import { orders, payments } from '@/database/schema';

export async function lockReconcileClaimContext(tx: Transaction, paymentId: number) {
  const [target] = await tx
    .select({ orderId: payments.orderId })
    .from(payments)
    .where(eq(payments.paymentId, paymentId))
    .limit(SINGLE_ROW_LIMIT);

  if (!target) {
    return null;
  }

  const [order] = await tx
    .select({
      orderStatus: orders.status,
      settledPaymentId: orders.settledPaymentId,
      orderPaidAt: orders.paidAt,
    })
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
      paidAt: payments.paidAt,
      refundStatus: payments.refundStatus,
      refundInitiatedAt: payments.refundInitiatedAt,
      refundLastCheckedAt: payments.refundLastCheckedAt,
      refundNextRetryAt: payments.refundNextRetryAt,
      refundRequiresReview: payments.refundRequiresReview,
      refundFailureCode: payments.refundFailureCode,
    })
    .from(payments)
    .where(and(eq(payments.orderId, target.orderId), ne(payments.status, PAYMENT_STATUS.FAILED)))
    .orderBy(asc(payments.paymentId))
    .for(ROW_LOCK_UPDATE);

  return {
    orderStatus: order.orderStatus,
    settledPaymentId: order.settledPaymentId ?? null,
    orderPaidAt: order.orderPaidAt ?? null,
    rows,
  };
}
