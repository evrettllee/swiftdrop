import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from '@jest/globals';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { ROLE } from '@/common/enums/role.enum';
import {
  assertRoleConfigurableCategories,
  extractStoredCategories,
  isCategoryEnabledInPreferences,
  isMandatoryNotificationCategory,
  mergeNotificationCategories,
  resolveRoleNotificationPreferences,
} from './user-settings-policy';

describe('user-settings-policy', () => {
  it('should resolve approved role-specific defaults when no settings row is stored', () => {
    expect(resolveRoleNotificationPreferences(ROLE.CLIENT, {})).toEqual({
      orders: true,
      payments: true,
      chat: true,
      support: true,
      security: true,
    });
    expect(resolveRoleNotificationPreferences(ROLE.COURIER, {})).toEqual({
      orders: true,
      chat: true,
      support: true,
      reviews: true,
      security: true,
    });
    expect(resolveRoleNotificationPreferences(ROLE.MANAGER, {})).toEqual({
      orders: true,
      support: true,
      operations: true,
      security: true,
    });
    expect(resolveRoleNotificationPreferences(ROLE.ADMIN, {})).toEqual({
      security: true,
    });
  });

  it('should always enforce mandatory security notifications and ignore corrupted or unknown keys', () => {
    const stored = {
      orders: false,
      payments: 'invalid',
      security: false,
      legacyCategory: false,
      chat: false,
    };

    expect(extractStoredCategories(stored)).toEqual({ orders: false, chat: false });
    expect(resolveRoleNotificationPreferences(ROLE.CLIENT, stored)).toEqual({
      orders: false,
      payments: true,
      chat: false,
      support: true,
      security: true,
    });
    expect(isCategoryEnabledInPreferences(ROLE.CLIENT, stored, NOTIFICATION_CATEGORY.CHAT)).toBe(
      false,
    );
    expect(isCategoryEnabledInPreferences(ROLE.MANAGER, stored, NOTIFICATION_CATEGORY.CHAT)).toBe(
      false,
    );
    expect(isMandatoryNotificationCategory(NOTIFICATION_CATEGORY.SECURITY)).toBe(true);
    expect(isMandatoryNotificationCategory(NOTIFICATION_CATEGORY.ORDERS)).toBe(false);
    expect(
      isCategoryEnabledInPreferences(ROLE.CLIENT, stored, NOTIFICATION_CATEGORY.SECURITY),
    ).toBe(true);
    expect(isCategoryEnabledInPreferences(ROLE.ADMIN, stored, NOTIFICATION_CATEGORY.SECURITY)).toBe(
      true,
    );
    expect(isCategoryEnabledInPreferences(ROLE.CLIENT, stored, NOTIFICATION_CATEGORY.ORDERS)).toBe(
      false,
    );
    expect(isCategoryEnabledInPreferences(ROLE.CLIENT, stored, NOTIFICATION_CATEGORY.REVIEWS)).toBe(
      false,
    );
    expect(
      isCategoryEnabledInPreferences(ROLE.ADMIN, stored, NOTIFICATION_CATEGORY.OPERATIONS),
    ).toBe(false);
  });

  it('should reject updates to categories unavailable for the user role', () => {
    expect(() => assertRoleConfigurableCategories(ROLE.CLIENT, { reviews: false })).toThrow(
      BadRequestException,
    );
    expect(() => assertRoleConfigurableCategories(ROLE.COURIER, { payments: false })).toThrow(
      BadRequestException,
    );
    expect(() => assertRoleConfigurableCategories(ROLE.MANAGER, { reviews: true })).toThrow(
      BadRequestException,
    );
    expect(() => assertRoleConfigurableCategories(ROLE.MANAGER, { chat: false })).toThrow(
      BadRequestException,
    );
    expect(() => assertRoleConfigurableCategories(ROLE.ADMIN, { chat: false })).toThrow(
      BadRequestException,
    );
    expect(() => assertRoleConfigurableCategories(ROLE.ADMIN, { orders: false })).toThrow(
      BadRequestException,
    );
    expect(() =>
      assertRoleConfigurableCategories(ROLE.COURIER, {
        reviews: false,
        support: false,
        chat: false,
      }),
    ).not.toThrow();
  });

  it('should preserve existing valid categories and strip rogue security key on merge', () => {
    expect(
      mergeNotificationCategories(
        { orders: false, payments: false, security: false, obsolete: true },
        { orders: true },
      ),
    ).toEqual({
      orders: true,
      payments: false,
    });
  });
});
