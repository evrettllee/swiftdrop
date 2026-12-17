import {
  ORDER_CANCELLED_BY,
  type OrderDetails,
  PAYMENT_REFUND_STATUS,
  PAYMENT_STATUS,
} from '@/shared/api';
import { UNPAID_ORDER_TTL_MINUTES } from '../config/payment-return';
import { STATUS_LINE_TEXTS as T } from '../config/texts';

function paidRefundNote(payment: NonNullable<OrderDetails['payment']>): string {
  if (
    payment.refundRequiresReview ||
    payment.refundStatus === PAYMENT_REFUND_STATUS.FAILED ||
    payment.refundStatus === PAYMENT_REFUND_STATUS.CANCELED
  ) {
    return T.REFUND_FAILED;
  }

  if (payment.refundStatus === PAYMENT_REFUND_STATUS.REQUIRES_ACTION) {
    return T.REFUND_REQUIRES_ACTION;
  }

  if (payment.refundStatus === PAYMENT_REFUND_STATUS.PENDING) {
    return T.REFUND_PROCESSING;
  }

  return T.REFUND_PENDING;
}

export function cancellationPaymentNote(order: OrderDetails): string {
  if (order.payment?.status === PAYMENT_STATUS.REFUNDED) {
    return T.REFUNDED;
  }

  if (order.payment?.status === PAYMENT_STATUS.PAID) {
    return paidRefundNote(order.payment);
  }

  return order.cancelledBy === ORDER_CANCELLED_BY.SYSTEM
    ? T.UNPAID_EXPIRED(UNPAID_ORDER_TTL_MINUTES)
    : T.UNPAID_CANCELLED;
}
