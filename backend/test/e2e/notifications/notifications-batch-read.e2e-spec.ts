import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { createTestApp } from '@test/support/app';
import { resetTestData } from '@test/support/database';
import {
  getUnreadNotificationsCount,
  insertNotificationRow,
  patchSelectedNotificationsRead,
} from '@test/support/notifications';
import { createRoleSession } from '@test/support/profile';

describe('Notifications batch mark-read API (e2e)', () => {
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

  it('should batch-mark selected own unread notifications, validate bounds, and skip foreign or read IDs', async () => {
    const alice = await createRoleSession(app, db, ROLE.CLIENT, '2');
    const bob = await createRoleSession(app, db, ROLE.CLIENT, '3');

    const a1 = await insertNotificationRow(db, {
      userId: alice.userId,
      category: NOTIFICATION_CATEGORY.ORDERS,
      eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
      title: 'A1',
      body: 'Body 1',
    });
    const a2 = await insertNotificationRow(db, {
      userId: alice.userId,
      category: NOTIFICATION_CATEGORY.ORDERS,
      eventType: NOTIFICATION_EVENT_TYPE.ORDER_PICKED_UP,
      title: 'A2',
      body: 'Body 2',
    });
    const aRead = await insertNotificationRow(db, {
      userId: alice.userId,
      category: NOTIFICATION_CATEGORY.PAYMENTS,
      eventType: NOTIFICATION_EVENT_TYPE.PAYMENT_SUCCEEDED,
      title: 'A3',
      body: 'Body 3',
      readAt: new Date('2026-11-29T10:00:00.000Z'),
    });
    const b1 = await insertNotificationRow(db, {
      userId: bob.userId,
      category: NOTIFICATION_CATEGORY.ORDERS,
      eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
      title: 'B1',
      body: 'Body B1',
    });

    await patchSelectedNotificationsRead(app, alice.cookies, { notificationIds: [] }).expect(
      HttpStatus.BAD_REQUEST,
    );

    const batchRes = await patchSelectedNotificationsRead(app, alice.cookies, {
      notificationIds: [a1, a2, a1, aRead, b1, 999999],
    }).expect(HttpStatus.OK);

    expect(batchRes.body.updatedIds).toEqual(expect.arrayContaining([a1, a2]));
    expect(batchRes.body.updatedIds).toHaveLength(2);
    expect(batchRes.body.updatedCount).toBe(2);
    expect(batchRes.body.readAt).toEqual(expect.any(String));

    const repeatRes = await patchSelectedNotificationsRead(app, alice.cookies, {
      notificationIds: [a1, a2],
    }).expect(HttpStatus.OK);
    expect(repeatRes.body.updatedIds).toEqual([]);
    expect(repeatRes.body.updatedCount).toBe(0);

    await getUnreadNotificationsCount(app, alice.cookies).expect(HttpStatus.OK, { unreadCount: 0 });
    await getUnreadNotificationsCount(app, bob.cookies).expect(HttpStatus.OK, { unreadCount: 1 });
  });
});
