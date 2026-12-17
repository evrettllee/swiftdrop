import { and, eq, sql } from 'drizzle-orm';
import { ROW_LOCK_UPDATE, SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ORDER_STATUS, type OrderStatus } from '@/common/enums/order-status.enum';
import { PAYMENT_REFUND_STATUS } from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import type { Transaction } from '@/database/database.module';
import { orders, payments } from '@/database/schema';
import { NOTIFICATION_EVENT_TEMPLATES } from '@/modules/notifications/constants/notification-texts.constants';
import type { CreateNotificationInput } from '@/modules/notifications/types/notifications.types';
import { REFUND_FAILURE_CODES } from '../constants/payments.constants';
import type { GatewayRefund, RefundProcessingOutcome } from '../types/payments.types';
import { hasOtherActivePaymentCoverage } from './refund-order-cancel';

export type PersistRefundResult = {
  outcome: RefundProcessingOutcome;
  notification: CreateNotificationInput | null;
  failureCode: string | null;
  failureSummary: string | null;
  discrepancySummary: string | null;
};

export async function lockPaymentForRefund(tx: Transaction, paymentId: number) {
  const [target] = await tx
    .select({ orderId: payments.orderId })
    .from(payments)
    .where(eq(payments.paymentId, paymentId))
    .limit(SINGLE_ROW_LIMIT);

  if (!target) {
    return undefined;
  }

  const [order] = await tx
    .select({ orderStatus: orders.status, clientId: orders.clientId })
    .from(orders)
    .where(eq(orders.orderId, target.orderId))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_UPDATE);

  if (!order) {
    return undefined;
  }

  const [payment] = await tx
    .select({
      orderId: payments.orderId,
      status: payments.status,
      refundStatus: payments.refundStatus,
      refundRequiresReview: payments.refundRequiresReview,
      refundEventAt: payments.refundEventAt,
      refundLastCheckedAt: payments.refundLastCheckedAt,
    })
    .from(payments)
    .where(eq(payments.paymentId, paymentId))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_UPDATE);

  return payment ? { ...payment, ...order } : undefined;
}

export async function persistSucceededRefundInTx(
  tx: Transaction,
  paymentId: number,
  current: { orderId: number; orderStatus: OrderStatus; clientId: number },
  refund: GatewayRefund,
  options: { now: Date; eventCreatedAt?: Date; allowCancelActiveOrder?: boolean },
): Promise<PersistRefundResult> {
  const [updated] = await tx
    .update(payments)
    .set({
      status: PAYMENT_STATUS.REFUNDED,
      refundedAt: sql`coalesce(${payments.refundedAt}, now())`,
      stripeRefundId: refund.refundId,
      refundStatus: PAYMENT_REFUND_STATUS.SUCCEEDED,
      refundInitiatedAt: sql`coalesce(${payments.refundInitiatedAt}, ${refund.createdAt ?? options.now})`,
      refundLastCheckedAt: options.now,
      refundNextRetryAt: null,
      refundFailureCode: null,
      refundFailureMessage: null,
      refundRequiresReview: false,
      refundEventAt: options.eventCreatedAt ?? refund.createdAt ?? options.now,
    })
    .where(and(eq(payments.paymentId, paymentId), eq(payments.status, PAYMENT_STATUS.PAID)))
    .returning({ orderId: payments.orderId });

  if (!updated) {
    return {
      outcome: 'skipped',
      notification: null,
      failureCode: null,
      failureSummary: null,
      discrepancySummary: null,
    };
  }

  return buildSucceededResult(
    tx,
    paymentId,
    current,
    updated.orderId,
    options.allowCancelActiveOrder,
  );
}

async function buildSucceededResult(
  tx: Transaction,
  paymentId: number,
  current: { orderId: number; orderStatus: OrderStatus; clientId: number },
  orderId: number,
  allowCancelActiveOrder?: boolean,
): Promise<PersistRefundResult> {
  const isPostPickupActive =
    allowCancelActiveOrder &&
    current.orderStatus !== ORDER_STATUS.CANCELLED &&
    current.orderStatus !== ORDER_STATUS.REJECTED;
  const discrepancySummary =
    isPostPickupActive && !(await hasOtherActivePaymentCoverage(tx, current.orderId, paymentId))
      ? `payment=${paymentId} order=${current.orderId} code=${REFUND_FAILURE_CODES.POST_PICKUP_EXTERNAL_REFUND}`
      : null;
  const template = NOTIFICATION_EVENT_TEMPLATES[NOTIFICATION_EVENT_TYPE.PAYMENT_REFUNDED];

  return {
    outcome: 'refunded',
    notification: {
      userId: current.clientId,
      category: NOTIFICATION_CATEGORY.PAYMENTS,
      eventType: NOTIFICATION_EVENT_TYPE.PAYMENT_REFUNDED,
      title: template.title,
      body: template.body(orderId),
      payload: { orderId, paymentId },
      eventKey: `payment_refunded:${paymentId}`,
    },
    failureCode: null,
    failureSummary: null,
    discrepancySummary,
  };
}
