import { ROLE, type Role } from '@/shared/session';

export const CONFIGURABLE_NOTIFICATION_CATEGORY = {
  ORDERS: 'orders',
  PAYMENTS: 'payments',
  CHAT: 'chat',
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

export const CONFIGURABLE_NOTIFICATION_CATEGORIES: readonly ConfigurableNotificationCategory[] =
  Object.values(CONFIGURABLE_NOTIFICATION_CATEGORY);

export const ROLE_CONFIGURABLE_CATEGORIES: Record<
  Role,
  readonly ConfigurableNotificationCategory[]
> = {
  [ROLE.CLIENT]: [
    CONFIGURABLE_NOTIFICATION_CATEGORY.ORDERS,
    CONFIGURABLE_NOTIFICATION_CATEGORY.PAYMENTS,
    CONFIGURABLE_NOTIFICATION_CATEGORY.CHAT,
    CONFIGURABLE_NOTIFICATION_CATEGORY.SUPPORT,
  ],
  [ROLE.COURIER]: [
    CONFIGURABLE_NOTIFICATION_CATEGORY.ORDERS,
    CONFIGURABLE_NOTIFICATION_CATEGORY.CHAT,
    CONFIGURABLE_NOTIFICATION_CATEGORY.SUPPORT,
    CONFIGURABLE_NOTIFICATION_CATEGORY.REVIEWS,
  ],
  [ROLE.MANAGER]: [
    CONFIGURABLE_NOTIFICATION_CATEGORY.ORDERS,
    CONFIGURABLE_NOTIFICATION_CATEGORY.SUPPORT,
    CONFIGURABLE_NOTIFICATION_CATEGORY.OPERATIONS,
  ],
  [ROLE.ADMIN]: [],
};

export const USER_SETTINGS_DEFAULTS = {
  CATEGORY_ENABLED: true,
  SOUND_ENABLED: true,
  SECURITY_ENABLED: true,
} as const;

export const SETTINGS_LOAD_STATUS = {
  IDLE: 'idle',
  LOADING: 'loading',
  READY: 'ready',
  ERROR: 'error',
} as const;

export type SettingsLoadStatus = (typeof SETTINGS_LOAD_STATUS)[keyof typeof SETTINGS_LOAD_STATUS];

export const SOUND_PREFERENCE_KEY = 'soundEnabled';

export function isCategoryAllowedForRole(
  role: Role,
  category: ConfigurableNotificationCategory,
): boolean {
  return ROLE_CONFIGURABLE_CATEGORIES[role].includes(category);
}
