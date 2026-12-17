import { PAYMENT_VIEW, type PaymentView } from '@/entities/order';
import { ORDER_STATUS } from '@/shared/api';
import type { ManagerOrderDetails } from '@/shared/staff-api';
import { MANAGER_ORDER_TEXTS } from '../config/texts';

const DISPUTED_PAYMENT_CODES = new Set([
  'ambiguous_settlement',
  'unexpected_existing_refunds',
  'conflicting_refund_id',
  'payment_intent_mismatch',
  'amount_mismatch',
  'currency_mismatch',
]);

const POST_PICKUP_EXTERNAL_REFUND_CODE = 'post_pickup_external_refund';

export type PaymentReviewNotice = {
  toneClass: string;
  text: string;
};

function resolveActiveReviewText(order: ManagerOrderDetails): string {
  const code = order.payment.refundFailureCode;
  const isDisputed = code !== null && DISPUTED_PAYMENT_CODES.has(code);

  if (order.status === ORDER_STATUS.AWAITING_CONFIRMATION) {
    return isDisputed
      ? MANAGER_ORDER_TEXTS.PAYMENT_REVIEW_CONFIRM_DISPUTED
      : MANAGER_ORDER_TEXTS.PAYMENT_REVIEW_CONFIRM_GENERAL;
  }

  if (code === POST_PICKUP_EXTERNAL_REFUND_CODE) {
    return MANAGER_ORDER_TEXTS.PAYMENT_REVIEW_ACTIVE_POST_PICKUP;
  }

  return isDisputed
    ? MANAGER_ORDER_TEXTS.PAYMENT_REVIEW_ACTIVE_DISPUTED
    : MANAGER_ORDER_TEXTS.PAYMENT_REVIEW_ACTIVE_GENERAL;
}

export function resolvePaymentReviewNotice(
  order: ManagerOrderDetails,
  view: PaymentView,
): PaymentReviewNotice | null {
  if (view === PAYMENT_VIEW.REVIEW_REQUIRED) {
    return {
      toneClass: 'mt-1 text-caption text-warning',
      text: resolveActiveReviewText(order),
    };
  }

  if (order.payment.refundRequiresReview) {
    return {
      toneClass: 'mt-1 text-caption text-danger',
      text: MANAGER_ORDER_TEXTS.REFUND_REVIEW_HINT,
    };
  }

  return null;
}
