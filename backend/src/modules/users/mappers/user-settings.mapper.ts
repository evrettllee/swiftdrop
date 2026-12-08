import type { RoleName } from '@/common/enums/role.enum';
import { USER_SETTINGS_DEFAULTS } from '../constants/user-settings.constants';
import type {
  EffectiveUserNotificationPreferences,
  UserSettingsResponse,
} from '../types/user-settings.types';
import { resolveRoleNotificationPreferences } from '../utils/user-settings-policy';

export type SettingsProjection = {
  notificationCategories: unknown;
  soundEnabled: boolean | null;
};

export function toUserSettingsResponse(
  role: RoleName,
  projection: SettingsProjection | null,
): UserSettingsResponse {
  return {
    notifications: resolveRoleNotificationPreferences(
      role,
      projection?.notificationCategories ?? {},
    ),
    soundEnabled: projection?.soundEnabled ?? USER_SETTINGS_DEFAULTS.SOUND_ENABLED,
  };
}

export function toEffectiveUserNotificationPreferences(
  userId: number,
  role: RoleName,
  projection: SettingsProjection | null,
): EffectiveUserNotificationPreferences {
  return {
    userId,
    role,
    ...toUserSettingsResponse(role, projection),
  };
}
