import { BadRequestException } from '@nestjs/common';
import {
  CONFIGURABLE_NOTIFICATION_CATEGORIES,
  NOTIFICATION_CATEGORY,
  type ConfigurableNotificationCategory,
  type NotificationCategory,
} from '@/common/enums/notification-category.enum';
import { ROLE, type RoleName } from '@/common/enums/role.enum';
import {
  ROLE_CONFIGURABLE_CATEGORIES,
  USER_SETTINGS_DEFAULTS,
  USER_SETTINGS_MESSAGES,
} from '../constants/user-settings.constants';
import type {
  ConfigurableCategoriesPatch,
  UserNotificationPreferences,
} from '../types/user-settings.types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readCategoryFlag(
  stored: Record<string, unknown>,
  category: ConfigurableNotificationCategory,
): boolean {
  const value = stored[category];

  return typeof value === 'boolean' ? value : USER_SETTINGS_DEFAULTS.CATEGORY_ENABLED;
}

export function isMandatoryNotificationCategory(category: NotificationCategory): boolean {
  return category === NOTIFICATION_CATEGORY.SECURITY;
}

export function isRoleConfigurableCategory(
  role: RoleName,
  category: ConfigurableNotificationCategory,
): boolean {
  return ROLE_CONFIGURABLE_CATEGORIES[role].includes(category);
}

export function extractStoredCategories(raw: unknown): ConfigurableCategoriesPatch {
  if (!isRecord(raw)) {
    return {};
  }

  const extracted: ConfigurableCategoriesPatch = {};

  for (const category of CONFIGURABLE_NOTIFICATION_CATEGORIES) {
    const value = raw[category];

    if (typeof value === 'boolean') {
      extracted[category] = value;
    }
  }

  return extracted;
}

export function assertRoleConfigurableCategories(
  role: RoleName,
  patch: ConfigurableCategoriesPatch | undefined,
): void {
  if (!patch) {
    return;
  }

  const allowed = new Set<ConfigurableNotificationCategory>(ROLE_CONFIGURABLE_CATEGORIES[role]);

  for (const category of CONFIGURABLE_NOTIFICATION_CATEGORIES) {
    if (patch[category] !== undefined && !allowed.has(category)) {
      throw new BadRequestException(USER_SETTINGS_MESSAGES.CATEGORY_UNAVAILABLE_FOR_ROLE);
    }
  }
}

export function mergeNotificationCategories(
  stored: unknown,
  patch: ConfigurableCategoriesPatch | undefined,
): ConfigurableCategoriesPatch {
  const next = extractStoredCategories(stored);

  if (!patch) {
    return next;
  }

  for (const category of CONFIGURABLE_NOTIFICATION_CATEGORIES) {
    const value = patch[category];

    if (typeof value === 'boolean') {
      next[category] = value;
    }
  }

  return next;
}

export function resolveRoleNotificationPreferences(
  role: RoleName,
  stored: unknown,
): UserNotificationPreferences {
  const record = isRecord(stored) ? stored : {};

  switch (role) {
    case ROLE.CLIENT:
      return {
        orders: readCategoryFlag(record, NOTIFICATION_CATEGORY.ORDERS),
        payments: readCategoryFlag(record, NOTIFICATION_CATEGORY.PAYMENTS),
        chat: readCategoryFlag(record, NOTIFICATION_CATEGORY.CHAT),
        support: readCategoryFlag(record, NOTIFICATION_CATEGORY.SUPPORT),
        security: USER_SETTINGS_DEFAULTS.SECURITY_ENABLED,
      };
    case ROLE.COURIER:
      return {
        orders: readCategoryFlag(record, NOTIFICATION_CATEGORY.ORDERS),
        chat: readCategoryFlag(record, NOTIFICATION_CATEGORY.CHAT),
        support: readCategoryFlag(record, NOTIFICATION_CATEGORY.SUPPORT),
        reviews: readCategoryFlag(record, NOTIFICATION_CATEGORY.REVIEWS),
        security: USER_SETTINGS_DEFAULTS.SECURITY_ENABLED,
      };
    case ROLE.MANAGER:
      return {
        orders: readCategoryFlag(record, NOTIFICATION_CATEGORY.ORDERS),
        support: readCategoryFlag(record, NOTIFICATION_CATEGORY.SUPPORT),
        operations: readCategoryFlag(record, NOTIFICATION_CATEGORY.OPERATIONS),
        security: USER_SETTINGS_DEFAULTS.SECURITY_ENABLED,
      };
    case ROLE.ADMIN:
      return {
        security: USER_SETTINGS_DEFAULTS.SECURITY_ENABLED,
      };
  }
}

export function isCategoryEnabledInPreferences(
  role: RoleName,
  stored: unknown,
  category: NotificationCategory,
): boolean {
  if (category === NOTIFICATION_CATEGORY.SECURITY) {
    return true;
  }

  if (!isRoleConfigurableCategory(role, category)) {
    return false;
  }

  const record = isRecord(stored) ? stored : {};

  return readCategoryFlag(record, category);
}
