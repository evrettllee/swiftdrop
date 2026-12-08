import { http, type HttpOptions } from '@/shared/api';
import type { Role } from '@/shared/session';
import {
  parseUserSettingsForRole,
  serializeUserSettingsUpdate,
  type UpdateUserSettingsInput,
  type UserSettings,
} from './user-settings-schemas';

export const USER_SETTINGS_API_PATHS = {
  ROOT: '/users/me/settings',
} as const;

export async function getUserSettings(
  role: Role,
  options: HttpOptions = {},
): Promise<UserSettings> {
  const data = await http.get(USER_SETTINGS_API_PATHS.ROOT, options);

  return parseUserSettingsForRole(role, data);
}

export async function updateUserSettings(
  role: Role,
  input: UpdateUserSettingsInput,
): Promise<UserSettings> {
  const payload = serializeUserSettingsUpdate(role, input);
  const data = await http.patch(USER_SETTINGS_API_PATHS.ROOT, payload);

  return parseUserSettingsForRole(role, data);
}
