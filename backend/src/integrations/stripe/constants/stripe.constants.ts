import { MS_PER_SECOND } from '@/common/constants/time.constants';

export const STRIPE_REQUEST_TIMEOUT_MS = 10 * MS_PER_SECOND;

export const STRIPE_CHECKOUT_MODE = 'payment';

// The key of the order id in the metadata of a Stripe session.
export const STRIPE_METADATA_ORDER_ID_KEY = 'orderId';

export const STRIPE_EVENT = {
  COMPLETED: 'checkout.session.completed',
  ASYNC_SUCCEEDED: 'checkout.session.async_payment_succeeded',
  EXPIRED: 'checkout.session.expired',
  REFUND_CREATED: 'refund.created',
  REFUND_UPDATED: 'refund.updated',
  REFUND_FAILED: 'refund.failed',
} as const;

export const STRIPE_PAYMENT_STATUS_PAID = 'paid';

export const SINGLE_ITEM_QUANTITY = 1;

export const STRIPE_REFUND_LIST_LIMIT = 100;
export const STRIPE_REFUND_LIST_MAX_PAGES = 10;
export const STRIPE_REFUND_LIST_TRUNCATED_ERROR = 'refund_list_truncated';

export const STRIPE_CHARGE_ALREADY_REFUNDED_CODE = 'charge_already_refunded';

export const STRIPE_REFUND_IDEMPOTENCY_PREFIX = 'refund-';
