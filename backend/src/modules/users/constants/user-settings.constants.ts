import {
  CONFIGURABLE_NOTIFICATION_CATEGORY,
  type ConfigurableNotificationCategory,
} from '@/common/enums/notification-category.enum';
import { ROLE, type RoleName } from '@/common/enums/role.enum';

export const USER_SETTINGS_ROUTES = {
  BASE: 'users/me/settings',
} as const;

export const USER_SETTINGS_DEFAULTS = {
  CATEGORY_ENABLED: true,
  SOUND_ENABLED: true,
  SECURITY_ENABLED: true,
} as const;

export const ROLE_CONFIGURABLE_CATEGORIES: Record<
  RoleName,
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

export const USER_SETTINGS_MESSAGES = {
  NOTHING_TO_UPDATE: 'Укажите хотя бы одну настройку для обновления',
  CATEGORY_UNAVAILABLE_FOR_ROLE: 'Эта категория уведомлений недоступна для вашей роли',
  SETTINGS_BUSY: 'Настройки сейчас обновляются, попробуйте ещё раз',
  INVALID_BOOLEAN: 'Значение настройки должно быть логическим типом',
} as const;

export const USER_SETTINGS_LOG_MESSAGES = {
  USER_BUSY: 'User settings lock contention',
  SETTINGS_UPDATED: 'User settings updated',
} as const;
