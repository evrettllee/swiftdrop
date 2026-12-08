import { z } from 'zod';
import { ROLE, type Role } from '@/shared/session';
import {
  CONFIGURABLE_NOTIFICATION_CATEGORIES,
  type ConfigurableNotificationCategory,
  isCategoryAllowedForRole,
} from '../config/settings-config';

const securityOnlyShape = {
  security: z.literal(true),
} as const;

export const clientNotificationsSchema = z.strictObject({
  orders: z.boolean(),
  payments: z.boolean(),
  chat: z.boolean(),
  support: z.boolean(),
  ...securityOnlyShape,
});

export const courierNotificationsSchema = z.strictObject({
  orders: z.boolean(),
  chat: z.boolean(),
  support: z.boolean(),
  reviews: z.boolean(),
  ...securityOnlyShape,
});

export const managerNotificationsSchema = z.strictObject({
  orders: z.boolean(),
  support: z.boolean(),
  operations: z.boolean(),
  ...securityOnlyShape,
});

export const adminNotificationsSchema = z.strictObject({
  ...securityOnlyShape,
});

export type ClientNotificationPreferences = z.infer<typeof clientNotificationsSchema>;
export type CourierNotificationPreferences = z.infer<typeof courierNotificationsSchema>;
export type ManagerNotificationPreferences = z.infer<typeof managerNotificationsSchema>;
export type AdminNotificationPreferences = z.infer<typeof adminNotificationsSchema>;

export type UserNotificationPreferences =
  | ClientNotificationPreferences
  | CourierNotificationPreferences
  | ManagerNotificationPreferences
  | AdminNotificationPreferences;

export type UserSettings = {
  notifications: UserNotificationPreferences;
  soundEnabled: boolean;
};

export type UpdateNotificationCategoriesInput = Partial<
  Record<ConfigurableNotificationCategory, boolean>
>;

export type UpdateUserSettingsInput = {
  notifications?: UpdateNotificationCategoriesInput;
  soundEnabled?: boolean;
};

const ROLE_NOTIFICATIONS_SCHEMAS: Record<Role, z.ZodType<UserNotificationPreferences>> = {
  [ROLE.CLIENT]: clientNotificationsSchema,
  [ROLE.COURIER]: courierNotificationsSchema,
  [ROLE.MANAGER]: managerNotificationsSchema,
  [ROLE.ADMIN]: adminNotificationsSchema,
};

const patchCategoriesSchema = z
  .strictObject({
    orders: z.boolean().optional(),
    payments: z.boolean().optional(),
    chat: z.boolean().optional(),
    support: z.boolean().optional(),
    reviews: z.boolean().optional(),
    operations: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined));

export const updateUserSettingsInputSchema = z
  .strictObject({
    notifications: patchCategoriesSchema.optional(),
    soundEnabled: z.boolean().optional(),
  })
  .refine((value) => value.notifications !== undefined || value.soundEnabled !== undefined);

export function parseUserSettingsForRole(role: Role, raw: unknown): UserSettings {
  const schema = z.strictObject({
    notifications: ROLE_NOTIFICATIONS_SCHEMAS[role],
    soundEnabled: z.boolean(),
  });

  return schema.parse(raw);
}

export function serializeUserSettingsUpdate(
  role: Role,
  input: UpdateUserSettingsInput,
): UpdateUserSettingsInput {
  const parsed = updateUserSettingsInputSchema.parse(input);

  if (parsed.notifications !== undefined) {
    for (const category of CONFIGURABLE_NOTIFICATION_CATEGORIES) {
      if (
        parsed.notifications[category] !== undefined &&
        !isCategoryAllowedForRole(role, category)
      ) {
        throw new Error(`Category ${category} is unavailable for role ${role}`);
      }
    }
  }

  return parsed;
}
