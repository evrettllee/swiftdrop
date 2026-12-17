import { MS_PER_MINUTE } from '@/common/constants/time.constants';

export const PAYMENTS_ROUTES = {
  BASE: 'payments',
  WEBHOOK: 'webhook',
} as const;

export const WEBHOOK_SIGNATURE_HEADER = 'stripe-signature';

export const PAYMENT_CURRENCY = 'usd';

export const CHECKOUT_SESSION_TTL_MINUTES = 31;

export const MIN_CHARGE_MINOR = 50;

export const PAYMENT_RECONCILIATION_INTERVAL_MS = 5 * MS_PER_MINUTE;
export const PAYMENT_RECONCILIATION_BATCH_SIZE = 50;
export const PAYMENT_RECONCILIATION_CLAIM_LEASE_MS = 3 * MS_PER_MINUTE;
export const PAYMENT_REFUND_BASE_RETRY_MS = 5 * MS_PER_MINUTE;
export const PAYMENT_REFUND_MAX_RETRY_MS = 60 * MS_PER_MINUTE;
export const PAYMENT_REFUND_MAX_TRANSIENT_ATTEMPTS = 12;

export const PAYMENT_EVENT = {
  PAID: 'paid',
  EXPIRED: 'expired',
  REFUND: 'refund',
} as const;

export const SESSION_EXPIRE_RESULT = {
  EXPIRED: 'expired',
  NOT_OPEN: 'not_open',
} as const;

export const CHECKOUT_SESSION_STATUS = {
  OPEN: 'open',
  COMPLETE: 'complete',
  EXPIRED: 'expired',
} as const;

export const PENDING_PAYMENT_OUTCOME = {
  FAILED: 'failed',
  REFUNDED: 'refunded',
  LEFT_PENDING: 'left_pending',
} as const;

export const ORDER_REFUND = {
  NONE: 'none',
  PENDING: 'pending',
  REQUIRES_ACTION: 'requires_action',
  FAILED: 'failed',
  REFUNDED: 'refunded',
} as const;

export const REFUND_FAILURE_CODES = {
  MISSING_PAYMENT_REF: 'missing_payment_ref',
  PAYMENT_INTENT_MISMATCH: 'payment_intent_mismatch',
  CURRENCY_MISMATCH: 'currency_mismatch',
  PARTIAL_REFUND: 'partial_refund',
  AMOUNT_MISMATCH: 'amount_mismatch',
  UNEXPECTED_EXISTING_REFUNDS: 'unexpected_existing_refunds',
  CONFLICTING_REFUND_ID: 'conflicting_refund_id',
  TRANSIENT_ERROR: 'transient_error',
  RETRY_EXHAUSTED: 'retry_exhausted',
  CANCELED: 'canceled',
  UNKNOWN_REFUND_STATUS: 'unknown_refund_status',
  POST_PICKUP_EXTERNAL_REFUND: 'post_pickup_external_refund',
  AMBIGUOUS_SETTLEMENT: 'ambiguous_settlement',
} as const;

// After the payment page the client comes back to the page of the order with this parameter.
export const ORDER_PAGE_PATH = '/orders';
export const PAYMENT_RETURN_PARAM = 'payment';
export const PAYMENT_RETURN_RESULT = {
  SUCCESS: 'success',
  CANCELLED: 'cancelled',
} as const;

// The line of the order on the payment page.
export const PAYMENT_DESCRIPTION_PREFIX = 'Доставка SwiftDrop, заказ №';

export const PAYMENTS_ERROR_MESSAGES = {
  GATEWAY_UNAVAILABLE: 'Платёжная система временно недоступна, попробуйте позже',
  INVALID_SIGNATURE: 'Недействительная подпись уведомления',
  ORDER_NOT_PAYABLE: 'Заказ нельзя оплатить: он уже оплачен или отменён',
  PAYMENT_ALREADY_STARTED: 'Оплата этого заказа уже начата. Обновите страницу заказа',
  AMOUNT_TOO_SMALL: 'Сумма заказа слишком мала для оплаты картой',
  START_FAILED: 'Не удалось начать оплату',
  REFUND_FAILED: 'Не удалось вернуть деньги, попробуйте позже',
} as const;
