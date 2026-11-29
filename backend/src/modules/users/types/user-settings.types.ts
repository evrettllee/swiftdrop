import type { ConfigurableNotificationCategory } from '@/common/enums/notification-category.enum';
import type { RoleName } from '@/common/enums/role.enum';

export type StoredNotificationCategories = Record<string, unknown>;

export type ClientNotificationPreferences = {
  orders: boolean;
  payments: boolean;
  chat: boolean;
  support: boolean;
  security: true;
};

export type CourierNotificationPreferences = {
  orders: boolean;
  chat: boolean;
  support: boolean;
  reviews: boolean;
  security: true;
};

export type ManagerNotificationPreferences = {
  orders: boolean;
  support: boolean;
  operations: boolean;
  security: true;
};

export type AdminNotificationPreferences = {
  security: true;
};

export type UserNotificationPreferences =
  | ClientNotificationPreferences
  | CourierNotificationPreferences
  | ManagerNotificationPreferences
  | AdminNotificationPreferences;

export type UserSettingsResponse = {
  notifications: UserNotificationPreferences;
  soundEnabled: boolean;
};

export type ConfigurableCategoriesPatch = Partial<
  Record<ConfigurableNotificationCategory, boolean>
>;

export type EffectiveUserNotificationPreferences = {
  userId: number;
  role: RoleName;
  notifications: UserNotificationPreferences;
  soundEnabled: boolean;
};
