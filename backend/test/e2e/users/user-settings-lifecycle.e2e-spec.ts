import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { getUniqueViolationConstraint } from '@/common/database/pg-errors';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { userSettings } from '@/database/schema';
import { UserSettingsService } from '@/modules/users/services/user-settings.service';
import { createAdmin } from '@test/support/admin';
import { deleteAdminUser } from '@test/support/admin-access';
import { createTestApp } from '@test/support/app';
import { resetTestData } from '@test/support/database';
import { createRoleSession } from '@test/support/profile';
import { getMySettings, patchMySettings } from '@test/support/user-settings';

describe('User settings persistence, concurrency, and account lifecycle (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetTestData(db);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should enforce one settings record per user and preserve all concurrent partial updates', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '1');

    const race = await Promise.all([
      patchMySettings(app, client.cookies).send({ notifications: { orders: false } }),
      patchMySettings(app, client.cookies).send({ notifications: { payments: false } }),
      patchMySettings(app, client.cookies).send({ soundEnabled: false }),
    ]);

    expect(
      race.every((res) => res.status === HttpStatus.OK || res.status === HttpStatus.CONFLICT),
    ).toBe(true);
    expect(race.some((res) => res.status === HttpStatus.OK)).toBe(true);

    const rows = await db.select().from(userSettings).where(eq(userSettings.userId, client.userId));
    expect(rows).toHaveLength(1);

    const final = await getMySettings(app, client.cookies).expect(HttpStatus.OK);
    if (race[0].status === HttpStatus.OK) {
      expect(final.body.notifications.orders).toBe(false);
    }
    if (race[1].status === HttpStatus.OK) {
      expect(final.body.notifications.payments).toBe(false);
    }
    if (race[2].status === HttpStatus.OK) {
      expect(final.body.soundEnabled).toBe(false);
    }

    let duplicateConstraint: string | null = null;
    try {
      await db.insert(userSettings).values({ userId: client.userId });
    } catch (error) {
      duplicateConstraint = getUniqueViolationConstraint(error);
    }

    expect(duplicateConstraint).toBe('user_settings_pkey');
  });

  it('should wipe settings on anonymization, keep old state on rollback, and satisfy Step 347 checks', async () => {
    const adminCookies = await createAdmin(app, db);
    const client = await createRoleSession(app, db, ROLE.CLIENT, '1');
    const courier = await createRoleSession(app, db, ROLE.COURIER, '2');
    const settingsService = app.get(UserSettingsService);

    await patchMySettings(app, client.cookies)
      .send({ notifications: { orders: false }, soundEnabled: false })
      .expect(HttpStatus.OK);

    await expect(
      db.transaction(async (tx) => {
        await tx
          .update(userSettings)
          .set({ soundEnabled: true })
          .where(eq(userSettings.userId, client.userId));
        throw new Error('rollback check');
      }),
    ).rejects.toThrow('rollback check');

    expect((await getMySettings(app, client.cookies).expect(HttpStatus.OK)).body).toEqual({
      notifications: { orders: false, payments: true, chat: true, support: true, security: true },
      soundEnabled: false,
    });

    const batchBefore = await settingsService.getEffectivePreferencesForUsers([
      client.userId,
      courier.userId,
      999999,
    ]);
    expect(batchBefore.get(client.userId)?.notifications).toEqual({
      orders: false,
      payments: true,
      chat: true,
      support: true,
      security: true,
    });
    expect(batchBefore.get(courier.userId)?.soundEnabled).toBe(true);
    expect(batchBefore.has(999999)).toBe(false);

    await deleteAdminUser(app, adminCookies, client.userId).expect(HttpStatus.OK);

    expect(
      await db.select().from(userSettings).where(eq(userSettings.userId, client.userId)),
    ).toHaveLength(0);
    await expect(settingsService.getEffectivePreferences(client.userId)).resolves.toBeNull();
    await expect(settingsService.isSoundEnabled(client.userId)).resolves.toBe(false);
    await expect(
      settingsService.isNotificationCategoryEnabled(client.userId, NOTIFICATION_CATEGORY.ORDERS),
    ).resolves.toBe(false);
    await expect(
      settingsService.isNotificationCategoryEnabled(client.userId, NOTIFICATION_CATEGORY.SECURITY),
    ).resolves.toBe(true);
  });
});
