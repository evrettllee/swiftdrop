export const PG_UNIQUE_VIOLATION_CODE = '23505';
// lock_not_available: the lock was not taken within lock_timeout.
export const PG_LOCK_NOT_AVAILABLE_CODE = '55P03';
export const PG_DEADLOCK_DETECTED_CODE = '40P01';
export const SINGLE_ROW_LIMIT = 1;
// FOR NO KEY UPDATE: the row is locked for changes, rows that only refer to it are not blocked.
export const ROW_LOCK_NO_KEY_UPDATE = 'no key update';
export const ROW_LOCK_UPDATE = 'update';
// FOR SHARE: the row cannot change until the commit, other readers that share it are not blocked.
export const ROW_LOCK_SHARE = 'share';
// The largest value of an integer column: a bigger id cannot exist and must not reach a query.
export const DB_INTEGER_MAX = 2_147_483_647;

// The partial unique index of the open payment attempt of an order.
export const PAYMENTS_ONE_PENDING_PER_ORDER_INDEX = 'payments_one_pending_per_order_uidx';
export const PAYMENTS_RECONCILE_REFUND_INDEX = 'payments_reconcile_refund_idx';
// The partial unique index that keeps one active order per courier.
export const ORDERS_ONE_ACTIVE_PER_COURIER_INDEX = 'orders_one_active_per_courier_uidx';
export const SERVICE_ZONES_NAME_INDEX = 'service_zones_name_lower_uidx';
export const USER_OAUTH_ACCOUNTS_PROVIDER_USER_UNIQUE = 'user_oauth_accounts_provider_user_uq';
export const USER_OAUTH_ACCOUNTS_USER_PROVIDER_UNIQUE = 'user_oauth_accounts_user_provider_uq';
export const SUPPORT_TICKETS_ONE_OPEN_PER_ORDER_INDEX = 'support_tickets_one_open_per_order_uidx';
export const ADDRESSES_ONE_DEFAULT_PER_USER_INDEX = 'addresses_one_default_per_user_uidx';
export const REVIEWS_ORDER_UNIQUE = 'reviews_orderId_unique';
export const NOTIFICATIONS_USER_EVENT_KEY_INDEX = 'notifications_user_event_key_uidx';
export const SUPPORT_MESSAGE_ATTACHMENTS_MESSAGE_POSITION_INDEX =
  'support_message_attachments_message_id_position_uidx';
export const ORDER_MESSAGE_ATTACHMENTS_MESSAGE_POSITION_INDEX =
  'order_message_attachments_message_id_position_uidx';
