import { and, asc, eq, inArray, isNull, ne, or } from 'drizzle-orm';
import { ROW_LOCK_UPDATE, SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import {
  CANCELLABLE_STATUSES,
  EXTERNAL_REFUND_CANCELLATION_REASON,
} from '@/common/constants/orders.constants';
import {
  type OrderTransaction,
  transitionOrderStatus,
} from '@/common/database/order-status-transition';
import { ORDER_OFFER_STATUS } from '@/common/enums/order-offer-status.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_REFUND_STATUS } from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import type { Database, Transaction } from '@/database/database.module';
import { payments, orderOffers, orders } from '@/database/schema';

const COVERAGE_FAIL_STATUSES = [
  PAYMENT_REFUND_STATUS.FAILED,
  PAYMENT_REFUND_STATUS.CANCELED,
] as const;

export async function hasOtherActivePaymentCoverage(
  executor: Database | Transaction,
  orderId: number,
  excludedPaymentId: number,
): Promise<boolean> {
  const [order] = await executor
    .select({ settledPaymentId: orders.settledPaymentId })
    .from(orders)
    .where(eq(orders.orderId, orderId))
    .limit(SINGLE_ROW_LIMIT);

  if (!order || order.settledPaymentId === null) {
    return false;
  }

  const rows = await executor
    .select({ paymentId: payments.paymentId })
    .from(payments)
    .where(
      and(
        eq(payments.orderId, orderId),
        eq(payments.paymentId, order.settledPaymentId),
        ne(payments.paymentId, excludedPaymentId),
        eq(payments.status, PAYMENT_STATUS.PAID),
        or(
          isNull(payments.refundStatus),
          inArray(payments.refundStatus, [...COVERAGE_FAIL_STATUSES]),
        ),
      ),
    )
    .limit(SINGLE_ROW_LIMIT);

  return rows.length > 0;
}

export async function cancelSoleActiveOrderInTx(
  orderTx: OrderTransaction,
  paymentId: number,
): Promise<void> {
  const { tx } = orderTx;
  const [target] = await tx
    .select({ orderId: payments.orderId })
    .from(payments)
    .where(eq(payments.paymentId, paymentId))
    .limit(SINGLE_ROW_LIMIT);

  if (!target) {
    return;
  }

  const [order] = await tx
    .select({ status: orders.status })
    .from(orders)
    .where(eq(orders.orderId, target.orderId))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_UPDATE);

  if (!order || !CANCELLABLE_STATUSES.includes(order.status)) {
    return;
  }

  await tx
    .select({ paymentId: payments.paymentId })
    .from(payments)
    .where(eq(payments.orderId, target.orderId))
    .orderBy(asc(payments.paymentId))
    .for(ROW_LOCK_UPDATE);

  if (await hasOtherActivePaymentCoverage(tx, target.orderId, paymentId)) {
    return;
  }

  await tx
    .update(orderOffers)
    .set({ status: ORDER_OFFER_STATUS.REVOKED })
    .where(
      and(
        eq(orderOffers.orderId, target.orderId),
        eq(orderOffers.status, ORDER_OFFER_STATUS.PENDING),
      ),
    );
  await transitionOrderStatus(orderTx, {
    orderId: target.orderId,
    from: CANCELLABLE_STATUSES,
    to: ORDER_STATUS.CANCELLED,
    changedBy: null,
    comment: EXTERNAL_REFUND_CANCELLATION_REASON,
  });
}
