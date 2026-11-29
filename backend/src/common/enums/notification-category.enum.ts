export const CONFIGURABLE_NOTIFICATION_CATEGORY = {
  ORDERS: 'orders',
  PAYMENTS: 'payments',
  SUPPORT: 'support',
  REVIEWS: 'reviews',
  OPERATIONS: 'operations',
} as const;

export type ConfigurableNotificationCategory =
  (typeof CONFIGURABLE_NOTIFICATION_CATEGORY)[keyof typeof CONFIGURABLE_NOTIFICATION_CATEGORY];

export const CONFIGURABLE_NOTIFICATION_CATEGORIES = Object.values(
  CONFIGURABLE_NOTIFICATION_CATEGORY,
);

export const NOTIFICATION_CATEGORY = {
  ...CONFIGURABLE_NOTIFICATION_CATEGORY,
  SECURITY: 'security',
} as const;

export type NotificationCategory =
  (typeof NOTIFICATION_CATEGORY)[keyof typeof NOTIFICATION_CATEGORY];

export const NOTIFICATION_CATEGORY_VALUES = Object.values(NOTIFICATION_CATEGORY);
