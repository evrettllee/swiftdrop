import { PAYMENT_VIEW, resolvePaidPaymentView, type PaymentView } from '@/entities/order';
import { ORDER_STATUS, type OrderDetails, PAYMENT_STATUS } from '@/shared/api';

export function getPaymentView(order: OrderDetails): PaymentView {
  const payment = order.payment;

  if (!payment) {
    return PAYMENT_VIEW.UNPAID;
  }

  if (payment.status === PAYMENT_STATUS.REFUNDED) {
    return PAYMENT_VIEW.REFUNDED;
  }

  if (payment.status === PAYMENT_STATUS.PAID) {
    return resolvePaidPaymentView(order.status, payment.refundStatus, payment.refundRequiresReview);
  }

  return PAYMENT_VIEW.UNPAID;
}

function getPaidAt(order: OrderDetails): Date | null {
  return (
    order.paidAt ??
    order.history.find((entry) => entry.status === ORDER_STATUS.AWAITING_CONFIRMATION)?.changedAt ??
    order.history.find((entry) => entry.status === ORDER_STATUS.CONFIRMED)?.changedAt ??
    null
  );
}

export function getPaymentTime(order: OrderDetails, view: PaymentView): Date | null {
  if (view === PAYMENT_VIEW.PAID) {
    return getPaidAt(order);
  }

  if (view === PAYMENT_VIEW.REFUNDED) {
    return order.payment?.refundedAt ?? null;
  }

  return null;
}

export function getTravelMinutes(order: OrderDetails): number | null {
  return order.estimatedMinutes;
}
