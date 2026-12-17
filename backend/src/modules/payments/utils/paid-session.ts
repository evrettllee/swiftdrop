import { eq } from 'drizzle-orm';
import { ROW_LOCK_UPDATE, SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { MODERATION_EXPIRATION_REASON } from '@/common/constants/orders.constants';
import type { OrderTransaction } from '@/common/database/order-status-transition';
import { transitionOrderStatus } from '@/common/database/order-status-transition';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { isModerationExpired, isPaymentExpired } from '@/common/utils/order-assignment-deadline';
import { orders } from '@/database/schema';
import { NOTIFICATION_EVENT_TEMPLATES } from '@/modules/notifications/constants/notification-texts.constants';
import type { CreateNotificationInput } from '@/modules/notifications/types/notifications.types';
import { PAYMENT_CURRENCY } from '../constants/payments.constants';
import type { CheckoutSessionState, PaidEvent } from '../types/payments.types';
import type { PaidPaymentDetails } from '../services/payment-settlement.service';
import { formatMinorAmount } from './payment-amount';
import { resolveHistoricalOrderSettlementInTx } from './settled-payment-resolution';

export function isValidPaymentCurrency(currency: string | null | undefined): boolean {
  return typeof currency === 'string' && currency.trim().toLowerCase() === PAYMENT_CURRENCY;
}

export function isValidPaymentMinorAmount(
  amountMinor: number | null | undefined,
): amountMinor is number {
  return typeof amountMinor === 'number' && Number.isInteger(amountMinor) && amountMinor >= 0;
}

export function toPaidSettlement(event: PaidEvent, paidAt?: Date): PaidPaymentDetails {
  const effectivePaidAt = paidAt ?? event.paidAt;

  return {
    sessionId: event.sessionId,
    paymentRef: event.paymentRef,
    orderId: event.orderId,
    amountMinor: event.amountMinor,
    currency: event.currency,
    ...(effectivePaidAt !== undefined ? { paidAt: effectivePaidAt } : {}),
  };
}

export function toReconciledPaidDetails(
  payment: { orderId: number; amountUsd: string; checkoutSessionId: string },
  session: CheckoutSessionState,
): PaidPaymentDetails | null {
  const currency = session.currency?.trim().toLowerCase() ?? null;
  const amountMinor = session.amountMinor;

  if (
    !session.paymentRef ||
    session.orderId !== payment.orderId ||
    !isValidPaymentCurrency(currency) ||
    !isValidPaymentMinorAmount(amountMinor) ||
    formatMinorAmount(amountMinor) !== payment.amountUsd ||
    currency === null
  ) {
    return null;
  }

  return {
    sessionId: payment.checkoutSessionId,
    paymentRef: session.paymentRef,
    orderId: payment.orderId,
    amountMinor,
    currency,
  };
}

export function buildPaymentSucceededNotification(
  userId: number,
  payment: { paymentId: number; orderId: number },
): CreateNotificationInput {
  const template = NOTIFICATION_EVENT_TEMPLATES[NOTIFICATION_EVENT_TYPE.PAYMENT_SUCCEEDED];

  return {
    userId,
    category: NOTIFICATION_CATEGORY.PAYMENTS,
    eventType: NOTIFICATION_EVENT_TYPE.PAYMENT_SUCCEEDED,
    title: template.title,
    body: template.body(payment.orderId),
    payload: { orderId: payment.orderId, paymentId: payment.paymentId },
    eventKey: `payment_paid:${payment.paymentId}`,
  };
}

export async function cancelLatePendingOrder(
  orderTx: OrderTransaction,
  order: { orderId: number; createdAt: Date },
  settledPaymentId: number,
  paidAt: Date,
  now: Date,
): Promise<'payment_expired' | 'moderation_expired' | null> {
  const paymentExpired = isPaymentExpired(order.createdAt, paidAt);

  if (!paymentExpired && !isModerationExpired(paidAt, now)) {
    return null;
  }

  await transitionOrderStatus(orderTx, {
    orderId: order.orderId,
    from: ORDER_STATUS.PENDING,
    to: ORDER_STATUS.CANCELLED,
    changedBy: null,
    ...(paymentExpired ? {} : { comment: MODERATION_EXPIRATION_REASON }),
    paidAt,
    settledPaymentId,
    now,
  });

  return paymentExpired ? 'payment_expired' : 'moderation_expired';
}

export async function lockOrderForPaidEvent(tx: OrderTransaction['tx'], orderId: number) {
  const [order] = await tx
    .select({
      orderId: orders.orderId,
      status: orders.status,
      clientId: orders.clientId,
      createdAt: orders.createdAt,
      settledPaymentId: orders.settledPaymentId,
    })
    .from(orders)
    .where(eq(orders.orderId, orderId))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_UPDATE);

  if (
    order &&
    order.settledPaymentId === null &&
    order.status !== ORDER_STATUS.PENDING &&
    order.status !== ORDER_STATUS.CANCELLED &&
    order.status !== ORDER_STATUS.REJECTED
  ) {
    await resolveHistoricalOrderSettlementInTx(tx, order.orderId);
  }

  return order;
}
