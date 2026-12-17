import { describe, expect, it } from '@jest/globals';
import { CONFIGURABLE_NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { updateUserSettingsSchema } from './update-user-settings.dto';

describe('updateUserSettingsSchema', () => {
  it('should accept partial notification category and sound updates when payload is valid', () => {
    expect(
      updateUserSettingsSchema.parse({
        notifications: {
          [CONFIGURABLE_NOTIFICATION_CATEGORY.ORDERS]: false,
          [CONFIGURABLE_NOTIFICATION_CATEGORY.SUPPORT]: true,
        },
        soundEnabled: false,
      }),
    ).toEqual({
      notifications: { orders: false, support: true },
      soundEnabled: false,
    });

    expect(updateUserSettingsSchema.parse({ soundEnabled: true })).toEqual({ soundEnabled: true });
    expect(
      updateUserSettingsSchema.parse({
        notifications: { [CONFIGURABLE_NOTIFICATION_CATEGORY.REVIEWS]: false },
      }),
    ).toEqual({ notifications: { reviews: false } });
    expect(
      updateUserSettingsSchema.parse({
        notifications: { [CONFIGURABLE_NOTIFICATION_CATEGORY.PAYMENTS]: false },
      }),
    ).toEqual({ notifications: { payments: false } });
  });

  it('should reject empty payloads when no setting field is provided', () => {
    expect(updateUserSettingsSchema.safeParse({}).success).toBe(false);
    expect(updateUserSettingsSchema.safeParse({ notifications: {} }).success).toBe(false);
  });

  it('should reject security field and unsupported preference keys when payload is strict', () => {
    expect(
      updateUserSettingsSchema.safeParse({
        notifications: { security: false },
      }).success,
    ).toBe(false);
    expect(
      updateUserSettingsSchema.safeParse({
        notifications: { security: true },
      }).success,
    ).toBe(false);
    expect(
      updateUserSettingsSchema.safeParse({
        notifications: { chat: false },
      }).success,
    ).toBe(false);
    expect(
      updateUserSettingsSchema.safeParse({
        notifications: { unknownCategory: false },
      }).success,
    ).toBe(false);
    expect(
      updateUserSettingsSchema.safeParse({
        theme: 'dark',
      }).success,
    ).toBe(false);
    expect(
      updateUserSettingsSchema.safeParse({
        sidebarCollapsed: true,
      }).success,
    ).toBe(false);
    expect(
      updateUserSettingsSchema.safeParse({
        notificationsEnabled: false,
      }).success,
    ).toBe(false);
  });

  it('should reject non-boolean setting values when payload types are invalid', () => {
    expect(
      updateUserSettingsSchema.safeParse({
        soundEnabled: 'false',
      }).success,
    ).toBe(false);
    expect(
      updateUserSettingsSchema.safeParse({
        notifications: { orders: 1 },
      }).success,
    ).toBe(false);
  });
});
