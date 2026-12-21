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

export const NOTIFICATION_EVENT_TYPE_VALUES = Object.values(NOTIFICATION_EVENT_TYPE);
