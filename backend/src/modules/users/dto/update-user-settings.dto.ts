import { z } from 'zod';
import { USER_SETTINGS_MESSAGES } from '../constants/user-settings.constants';

const settingsBooleanSchema = z.boolean({ error: USER_SETTINGS_MESSAGES.INVALID_BOOLEAN });

const notificationCategoriesPatchSchema = z
  .strictObject({
    orders: settingsBooleanSchema.optional(),
    payments: settingsBooleanSchema.optional(),
    chat: settingsBooleanSchema.optional(),
    support: settingsBooleanSchema.optional(),
    reviews: settingsBooleanSchema.optional(),
    operations: settingsBooleanSchema.optional(),
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: USER_SETTINGS_MESSAGES.NOTHING_TO_UPDATE,
  });

export const updateUserSettingsSchema = z
  .strictObject({
    notifications: notificationCategoriesPatchSchema.optional(),
    soundEnabled: settingsBooleanSchema.optional(),
  })
  .refine((value) => value.notifications !== undefined || value.soundEnabled !== undefined, {
    message: USER_SETTINGS_MESSAGES.NOTHING_TO_UPDATE,
  });

export type UpdateUserSettingsDto = z.infer<typeof updateUserSettingsSchema>;
