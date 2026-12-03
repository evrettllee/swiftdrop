import { expect, test } from '@playwright/test';
import { ROLE } from '@/shared/session';
import {
  CONFIGURABLE_NOTIFICATION_CATEGORY,
  NOTIFICATION_CATEGORY,
  ROLE_CONFIGURABLE_CATEGORIES,
  USER_SETTINGS_DEFAULTS,
} from '../config/settings-config';
import { parseUserSettingsForRole, serializeUserSettingsUpdate } from './user-settings-schemas';

test('should map approved configurable categories for client, courier, manager and admin roles', () => {
  expect(ROLE_CONFIGURABLE_CATEGORIES[ROLE.CLIENT]).toEqual([
    CONFIGURABLE_NOTIFICATION_CATEGORY.ORDERS,
    CONFIGURABLE_NOTIFICATION_CATEGORY.PAYMENTS,
    CONFIGURABLE_NOTIFICATION_CATEGORY.CHAT,
    CONFIGURABLE_NOTIFICATION_CATEGORY.SUPPORT,
  ]);
  expect(ROLE_CONFIGURABLE_CATEGORIES[ROLE.COURIER]).toEqual([
    CONFIGURABLE_NOTIFICATION_CATEGORY.ORDERS,
    CONFIGURABLE_NOTIFICATION_CATEGORY.CHAT,
    CONFIGURABLE_NOTIFICATION_CATEGORY.SUPPORT,
    CONFIGURABLE_NOTIFICATION_CATEGORY.REVIEWS,
  ]);
  expect(ROLE_CONFIGURABLE_CATEGORIES[ROLE.MANAGER]).toEqual([
    CONFIGURABLE_NOTIFICATION_CATEGORY.ORDERS,
    CONFIGURABLE_NOTIFICATION_CATEGORY.SUPPORT,
    CONFIGURABLE_NOTIFICATION_CATEGORY.OPERATIONS,
  ]);
  expect(ROLE_CONFIGURABLE_CATEGORIES[ROLE.ADMIN]).toEqual([]);
  expect('all' in NOTIFICATION_CATEGORY).toBe(false);
  expect(USER_SETTINGS_DEFAULTS).toEqual({
    CATEGORY_ENABLED: true,
    SOUND_ENABLED: true,
    SECURITY_ENABLED: true,
  });
});

test('should parse role payloads strictly and reject disabled security or foreign categories', () => {
  expect(
    parseUserSettingsForRole(ROLE.CLIENT, {
      notifications: { orders: true, payments: false, chat: true, support: true, security: true },
      soundEnabled: true,
    }),
  ).toEqual({
    notifications: { orders: true, payments: false, chat: true, support: true, security: true },
    soundEnabled: true,
  });

  expect(
    parseUserSettingsForRole(ROLE.ADMIN, {
      notifications: { security: true },
      soundEnabled: false,
    }),
  ).toEqual({
    notifications: { security: true },
    soundEnabled: false,
  });

  expect(() =>
    parseUserSettingsForRole(ROLE.COURIER, {
      notifications: { orders: true, chat: true, support: true, reviews: true, security: false },
      soundEnabled: true,
    }),
  ).toThrow();

  expect(() =>
    parseUserSettingsForRole(ROLE.MANAGER, {
      notifications: { orders: true, support: true, operations: true, chat: true, security: true },
      soundEnabled: true,
    }),
  ).toThrow();
});

test('should serialize allowed role updates and reject global, security, or cross-role mutations', () => {
  expect(serializeUserSettingsUpdate(ROLE.CLIENT, { notifications: { chat: false } })).toEqual({
    notifications: { chat: false },
  });
  expect(serializeUserSettingsUpdate(ROLE.ADMIN, { soundEnabled: false })).toEqual({
    soundEnabled: false,
  });

  expect(() =>
    serializeUserSettingsUpdate(ROLE.ADMIN, { notifications: { orders: false } }),
  ).toThrow();
  expect(() =>
    serializeUserSettingsUpdate(ROLE.MANAGER, { notifications: { chat: false } }),
  ).toThrow();
  expect(() => serializeUserSettingsUpdate(ROLE.CLIENT, {})).toThrow();
  expect(() =>
    serializeUserSettingsUpdate(
      ROLE.CLIENT,
      JSON.parse('{"notifications":{"security":false}}') as never,
    ),
  ).toThrow();
  expect(() =>
    serializeUserSettingsUpdate(
      ROLE.CLIENT,
      JSON.parse('{"notifications":{"all":false}}') as never,
    ),
  ).toThrow();
});
