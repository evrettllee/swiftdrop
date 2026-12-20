export const CONFIGURABLE_NOTIFICATION_CATEGORY = {
  ORDERS: 'orders',
  PAYMENTS: 'payments',
  SUPPORT: 'support',
  REVIEWS: 'reviews',
  OPERATIONS: 'operations',
} as const;

export type ConfigurableNotificationCategory =
  (typeof CONFIGURABLE_NOTIFICATION_CATEGORY)[keyof typeof CONFIGURABLE_NOTIFICATION_CATEGORY];

export const NOTIFICATION_CATEGORY = {
  ...CONFIGURABLE_NOTIFICATION_CATEGORY,
  SECURITY: 'security',
} as const;

export type NotificationCategory =
  (typeof NOTIFICATION_CATEGORY)[keyof typeof NOTIFICATION_CATEGORY];

export const NOTIFICATION_CATEGORY_VALUES = [
  NOTIFICATION_CATEGORY.ORDERS,
  NOTIFICATION_CATEGORY.PAYMENTS,
  NOTIFICATION_CATEGORY.SUPPORT,
  NOTIFICATION_CATEGORY.REVIEWS,
  NOTIFICATION_CATEGORY.OPERATIONS,
  NOTIFICATION_CATEGORY.SECURITY,
] as const satisfies readonly NotificationCategory[];

export const CONFIGURABLE_NOTIFICATION_CATEGORIES: readonly ConfigurableNotificationCategory[] =
  Object.values(CONFIGURABLE_NOTIFICATION_CATEGORY);

export const NOTIFICATION_EVENT_TYPE = {
  ORDER_AWAITING_CONFIRMATION: 'order_awaiting_confirmation',
  ORDER_CONFIRMED: 'order_confirmed',
  ORDER_REJECTED: 'order_rejected',
  ORDER_OFFER_RECEIVED: 'order_offer_received',
  ORDER_COURIER_ASSIGNED: 'order_courier_assigned',
  ORDER_ASSIGNED: 'order_assigned',
  ORDER_UNASSIGNED: 'order_unassigned',
  ORDER_PICKED_UP: 'order_picked_up',
  ORDER_IN_TRANSIT: 'order_in_transit',
  ORDER_DELIVERED: 'order_delivered',
  ORDER_CANCELLED: 'order_cancelled',
  ORDER_MANUAL_ASSIGNMENT: 'order_manual_assignment',
  PAYMENT_SUCCEEDED: 'payment_succeeded',
  PAYMENT_REFUNDED: 'payment_refunded',
  SUPPORT_TICKET_CREATED: 'support_ticket_created',
  SUPPORT_TICKET_REPLY: 'support_ticket_reply',
  SUPPORT_TICKET_CLOSED: 'support_ticket_closed',
  REVIEW_RECEIVED: 'review_received',
  SECURITY_PASSWORD_CHANGED: 'security_password_changed',
  SECURITY_INITIAL_PASSWORD_SET: 'security_initial_password_set',
  SECURITY_PASSWORD_RECOVERED: 'security_password_recovered',
  SECURITY_PASSWORD_RESET_COMPLETED: 'security_password_reset_completed',
  SECURITY_EMAIL_VERIFIED: 'security_email_verified',
  SECURITY_EMAIL_CHANGED: 'security_email_changed',
  SECURITY_SESSIONS_REVOKED: 'security_sessions_revoked',
  SECURITY_ADMIN_PASSWORD_RESET: 'security_admin_password_reset',
  SECURITY_ADMIN_SESSIONS_REVOKED: 'security_admin_sessions_revoked',
  SECURITY_OAUTH_LINKED: 'security_oauth_linked',
  SECURITY_OAUTH_UNLINKED: 'security_oauth_unlinked',
  LEGACY_ORDER: 'legacy_order',
  LEGACY_PAYMENT: 'legacy_payment',
} as const;

export type NotificationEventType =
  (typeof NOTIFICATION_EVENT_TYPE)[keyof typeof NOTIFICATION_EVENT_TYPE];

export const NOTIFICATION_READ_STATUS_FILTER = {
  ALL: 'all',
  UNREAD: 'unread',
  READ: 'read',
} as const;

export type NotificationReadStatusFilter =
  (typeof NOTIFICATION_READ_STATUS_FILTER)[keyof typeof NOTIFICATION_READ_STATUS_FILTER];

export const NOTIFICATION_PERIOD_FILTER = {
  ALL: 'all',
  TODAY: 'today',
  DAYS_7: '7d',
  DAYS_30: '30d',
} as const;

export type NotificationPeriodFilter =
  (typeof NOTIFICATION_PERIOD_FILTER)[keyof typeof NOTIFICATION_PERIOD_FILTER];

export const NOTIFICATION_SORT_OPTION = {
  NEWEST: 'createdAt:desc',
  OLDEST: 'createdAt:asc',
} as const;

export type NotificationSortOption =
  (typeof NOTIFICATION_SORT_OPTION)[keyof typeof NOTIFICATION_SORT_OPTION];
