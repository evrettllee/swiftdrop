import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import { DatabaseError } from 'pg';
import { PG_LOCK_NOT_AVAILABLE_CODE } from '@/common/constants/database.constants';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { ROLE } from '@/common/enums/role.enum';
import type { Database, Transaction } from '@/database/database.module';
import { queueDatabase } from '@test/support/queue-database';
import { UserSettingsService } from './user-settings.service';

function makeService(rows: unknown[][]) {
  const fake = queueDatabase(rows);
  const db = {
    transaction: <T>(work: (tx: Transaction) => Promise<T>) => work(fake.tx),
    select: (...args: Parameters<Transaction['select']>) => fake.tx.select(...args),
  } as unknown as Database;

  return { fake, service: new UserSettingsService(db) };
}

describe('UserSettingsService', () => {
  it('should return role defaults without writing when settings row is absent', async () => {
    const { fake, service } = makeService([
      [{ userId: 10, roleName: ROLE.CLIENT, notificationCategories: null, soundEnabled: null }],
    ]);

    await expect(service.getSettings(10)).resolves.toEqual({
      notifications: { orders: true, payments: true, chat: true, support: true, security: true },
      soundEnabled: true,
    });
    expect(fake.calls.some((call) => call.method === 'insert')).toBe(false);
  });

  it('should throw UnauthorizedException when user is missing on GET', async () => {
    const { service } = makeService([[]]);
    await expect(service.getSettings(99)).rejects.toThrow(UnauthorizedException);
  });

  it('should reject updates to categories outside the authenticated role before writing', async () => {
    const { fake, service } = makeService([
      [{ userId: 11, roleName: ROLE.CLIENT, isBlocked: false, deletedAt: null }],
    ]);

    await expect(service.updateSettings(11, { notifications: { reviews: false } })).rejects.toThrow(
      BadRequestException,
    );
    expect(fake.consumed()).toBe(1);
    expect(fake.calls.some((call) => call.method === 'insert')).toBe(false);
  });

  it('should reject updates when active user is blocked or deleted', async () => {
    const blocked = makeService([
      [{ userId: 11, roleName: ROLE.CLIENT, isBlocked: true, deletedAt: null }],
    ]).service;
    const deleted = makeService([
      [{ userId: 11, roleName: ROLE.CLIENT, isBlocked: false, deletedAt: new Date() }],
    ]).service;

    await expect(blocked.updateSettings(11, { soundEnabled: false })).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(deleted.updateSettings(11, { soundEnabled: false })).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should merge partial category updates and preserve sound and valid stored flags', async () => {
    const { fake, service } = makeService([
      [{ userId: 12, roleName: ROLE.COURIER, isBlocked: false, deletedAt: null }],
      [
        {
          notificationCategories: { orders: false, security: false, obsolete: false },
          soundEnabled: false,
        },
      ],
      [{ notificationCategories: { orders: false, reviews: false }, soundEnabled: false }],
    ]);

    await expect(
      service.updateSettings(12, { notifications: { reviews: false } }),
    ).resolves.toEqual({
      notifications: { orders: false, chat: true, support: true, reviews: false, security: true },
      soundEnabled: false,
    });
    expect(fake.calls.some((call) => call.method === 'insert')).toBe(true);
  });

  it('should skip database upsert on idempotent repeat update when stored row already matches', async () => {
    const { fake, service } = makeService([
      [{ userId: 12, roleName: ROLE.MANAGER, isBlocked: false, deletedAt: null }],
      [{ notificationCategories: { operations: false }, soundEnabled: false }],
    ]);

    await expect(
      service.updateSettings(12, { notifications: { operations: false } }),
    ).resolves.toEqual({
      notifications: { orders: true, support: true, operations: false, security: true },
      soundEnabled: false,
    });
    expect(fake.calls.some((call) => call.method === 'insert')).toBe(false);
  });

  it('should translate lock timeout errors into ConflictException on concurrent update', async () => {
    const lockError = new DatabaseError('lock timeout', 0, 'error');
    lockError.code = PG_LOCK_NOT_AVAILABLE_CODE;
    const db = { transaction: () => Promise.reject(lockError) } as unknown as Database;

    await expect(
      new UserSettingsService(db).updateSettings(12, { soundEnabled: false }),
    ).rejects.toThrow(ConflictException);
  });

  it('should evaluate Step 347 checks with mandatory security bypass and batch loading', async () => {
    const empty = makeService([]);
    await expect(empty.service.getEffectivePreferencesForUsers([])).resolves.toEqual(new Map());
    expect(empty.fake.consumed()).toBe(0);
    await expect(
      empty.service.isNotificationCategoryEnabled(999, NOTIFICATION_CATEGORY.SECURITY),
    ).resolves.toBe(true);
    expect(empty.fake.consumed()).toBe(0);

    const mgrRow = {
      userId: 15,
      roleName: ROLE.MANAGER,
      notificationCategories: { operations: false, security: false },
      soundEnabled: false,
    };
    const checks = makeService([[mgrRow], [mgrRow], [mgrRow], [mgrRow], []]);

    await expect(
      checks.service.isNotificationCategoryEnabled(15, NOTIFICATION_CATEGORY.OPERATIONS),
    ).resolves.toBe(false);
    await expect(
      checks.service.isNotificationCategoryEnabled(15, NOTIFICATION_CATEGORY.ORDERS),
    ).resolves.toBe(true);
    await expect(
      checks.service.isNotificationCategoryEnabled(15, NOTIFICATION_CATEGORY.REVIEWS),
    ).resolves.toBe(false);
    await expect(checks.service.isSoundEnabled(15)).resolves.toBe(false);
    await expect(checks.service.getEffectivePreferences(999)).resolves.toBeNull();

    const batch = makeService([
      [{ userId: 15, roleName: ROLE.ADMIN, notificationCategories: null, soundEnabled: null }],
    ]);
    const prefs = await batch.service.getEffectivePreferencesForUsers([15, 15, 16]);
    expect(prefs.get(15)).toEqual({
      userId: 15,
      role: ROLE.ADMIN,
      notifications: { security: true },
      soundEnabled: true,
    });
    expect(prefs.has(16)).toBe(false);
  });
});
