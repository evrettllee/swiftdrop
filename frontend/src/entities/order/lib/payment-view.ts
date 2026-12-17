import {
  ORDER_STATUS,
  type OrderStatus,
  PAYMENT_REFUND_STATUS,
  type PaymentRefundStatus,
} from '@/shared/api';
import { PAYMENT_VIEW, type PaymentView } from '../config/payment-view';

export function resolveRefundPaymentView(
  refundStatus: PaymentRefundStatus | null,
  refundRequiresReview: boolean,
): PaymentView {
  if (
    refundRequiresReview ||
    refundStatus === PAYMENT_REFUND_STATUS.FAILED ||
    refundStatus === PAYMENT_REFUND_STATUS.CANCELED
  ) {
    return PAYMENT_VIEW.REFUND_FAILED;
  }

  if (refundStatus === PAYMENT_REFUND_STATUS.REQUIRES_ACTION) {
    return PAYMENT_VIEW.REFUND_REQUIRES_ACTION;
  }

  if (refundStatus === PAYMENT_REFUND_STATUS.PENDING) {
    return PAYMENT_VIEW.REFUND_PROCESSING;
  }

  return PAYMENT_VIEW.REFUND_PENDING;
}

export function isRefundOrderContext(
  orderStatus: OrderStatus,
  refundStatus: PaymentRefundStatus | null,
): boolean {
  return (
    orderStatus === ORDER_STATUS.CANCELLED ||
    orderStatus === ORDER_STATUS.REJECTED ||
    refundStatus !== null
  );
}

export function resolvePaidPaymentView(
  orderStatus: OrderStatus,
  refundStatus: PaymentRefundStatus | null,
  refundRequiresReview: boolean,
): PaymentView {
  if (isRefundOrderContext(orderStatus, refundStatus)) {
    return resolveRefundPaymentView(refundStatus, refundRequiresReview);
  }

  return refundRequiresReview ? PAYMENT_VIEW.REVIEW_REQUIRED : PAYMENT_VIEW.PAID;
}
