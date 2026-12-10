import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { userSettings } from '@/database/schema';
import { UserSettingsService } from '@/modules/users/services/user-settings.service';
import { createTestApp } from '@test/support/app';
import { resetTestData } from '@test/support/database';
import { createRoleSession } from '@test/support/profile';
import { getMySettings, patchMySettings } from '@test/support/user-settings';

describe('User settings notification categories, security, and sound (e2e)', () => {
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

  it('should enforce role-specific category availability and preserve partial updates', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '1');
    const courier = await createRoleSession(app, db, ROLE.COURIER, '2');
    const manager = await createRoleSession(app, db, ROLE.MANAGER, '3');
    const admin = await createRoleSession(app, db, ROLE.ADMIN, '4');

    await patchMySettings(app, client.cookies)
      .send({ notifications: { reviews: false } })
      .expect(HttpStatus.BAD_REQUEST);
    await patchMySettings(app, client.cookies)
      .send({ notifications: { operations: false } })
      .expect(HttpStatus.BAD_REQUEST);
    await patchMySettings(app, courier.cookies)
      .send({ notifications: { payments: false } })
      .expect(HttpStatus.BAD_REQUEST);
    await patchMySettings(app, courier.cookies)
      .send({ notifications: { operations: false } })
      .expect(HttpStatus.BAD_REQUEST);
    await patchMySettings(app, manager.cookies)
      .send({ notifications: { payments: false } })
      .expect(HttpStatus.BAD_REQUEST);
    await patchMySettings(app, manager.cookies)
      .send({ notifications: { reviews: false } })
      .expect(HttpStatus.BAD_REQUEST);
    await patchMySettings(app, client.cookies)
      .send({ notifications: { chat: false } })
      .expect(HttpStatus.BAD_REQUEST);
    await patchMySettings(app, courier.cookies)
      .send({ notifications: { chat: false } })
      .expect(HttpStatus.BAD_REQUEST);
    await patchMySettings(app, manager.cookies)
      .send({ notifications: { chat: false } })
      .expect(HttpStatus.BAD_REQUEST);
    await patchMySettings(app, admin.cookies)
      .send({ notifications: { chat: false } })
      .expect(HttpStatus.BAD_REQUEST);
    await patchMySettings(app, admin.cookies)
      .send({ notifications: { orders: false } })
      .expect(HttpStatus.BAD_REQUEST);

    await patchMySettings(app, client.cookies)
      .send({ notifications: { payments: false } })
      .expect(HttpStatus.OK);
    const afterSoundChange = await patchMySettings(app, client.cookies)
      .send({ soundEnabled: false })
      .expect(HttpStatus.OK);
    expect(afterSoundChange.body).toEqual({
      notifications: { orders: true, payments: false, support: true, security: true },
      soundEnabled: false,
    });

    const courierSaved = await patchMySettings(app, courier.cookies)
      .send({ notifications: { reviews: false, orders: false } })
      .expect(HttpStatus.OK);
    expect(courierSaved.body).toEqual({
      notifications: { orders: false, support: true, reviews: false, security: true },
      soundEnabled: true,
    });

    const managerSaved = await patchMySettings(app, manager.cookies)
      .send({ notifications: { operations: false } })
      .expect(HttpStatus.OK);
    expect(managerSaved.body).toEqual({
      notifications: { orders: true, support: true, operations: false, security: true },
      soundEnabled: true,
    });
  });

  it('should block attempts to disable security and sanitize unknown or corrupted stored categories', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '1');
    const settingsService = app.get(UserSettingsService);

    await patchMySettings(app, client.cookies)
      .send({ notifications: { security: false } })
      .expect(HttpStatus.BAD_REQUEST);
    await patchMySettings(app, client.cookies)
      .send({ notifications: { security: true } })
      .expect(HttpStatus.BAD_REQUEST);

    await db.insert(userSettings).values({
      userId: client.userId,
      notificationCategories: {
        orders: false,
        payments: 'invalid',
        security: false,
        legacyCategory: false,
        chat: false,
      },
      soundEnabled: false,
    });

    const fetched = await getMySettings(app, client.cookies).expect(HttpStatus.OK);
    expect(fetched.body).toEqual({
      notifications: { orders: false, payments: true, support: true, security: true },
      soundEnabled: false,
    });

    await expect(
      settingsService.isNotificationCategoryEnabled(client.userId, NOTIFICATION_CATEGORY.SECURITY),
    ).resolves.toBe(true);
    await expect(
      settingsService.isNotificationCategoryEnabled(client.userId, NOTIFICATION_CATEGORY.ORDERS),
    ).resolves.toBe(false);
    await expect(
      settingsService.isNotificationCategoryEnabled(client.userId, NOTIFICATION_CATEGORY.SUPPORT),
    ).resolves.toBe(true);
    await expect(settingsService.isSoundEnabled(client.userId)).resolves.toBe(false);

    const normalized = await patchMySettings(app, client.cookies)
      .send({ notifications: { support: false } })
      .expect(HttpStatus.OK);
    expect(normalized.body).toEqual({
      notifications: { orders: false, payments: true, support: false, security: true },
      soundEnabled: false,
    });
    expect(
      await settingsService.isNotificationCategoryEnabled(
        client.userId,
        NOTIFICATION_CATEGORY.SECURITY,
      ),
    ).toBe(true);
  });
});
