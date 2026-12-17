import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { createAdmin } from '@test/support/admin';
import { deleteAdminUser, postBlock } from '@test/support/admin-access';
import { createTestApp } from '@test/support/app';
import { resetTestData } from '@test/support/database';
import {
  getNotifications,
  getUnreadNotificationsCount,
  insertNotificationRow,
  listDbUserNotifications,
  patchAllNotificationsRead,
  patchNotificationRead,
} from '@test/support/notifications';
import { createRoleSession } from '@test/support/profile';

describe('Notifications REST API and DB constraints (e2e)', () => {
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

  it('should reject unauthenticated requests and blocked or deleted users', async () => {
    await getNotifications(app).expect(HttpStatus.UNAUTHORIZED);
    await getUnreadNotificationsCount(app).expect(HttpStatus.UNAUTHORIZED);
    await patchNotificationRead(app, undefined, 1).expect(HttpStatus.UNAUTHORIZED);
    await patchAllNotificationsRead(app).expect(HttpStatus.UNAUTHORIZED);

    const admin = await createAdmin(app, db);
    const blocked = await createRoleSession(app, db, ROLE.CLIENT, '10');
    const deleted = await createRoleSession(app, db, ROLE.CLIENT, '11');

    await postBlock(app, admin, blocked.userId).expect(HttpStatus.OK);
    await deleteAdminUser(app, admin, deleted.userId).expect(HttpStatus.OK);

    await getNotifications(app, blocked.cookies).expect(HttpStatus.UNAUTHORIZED);
    await getNotifications(app, deleted.cookies).expect(HttpStatus.UNAUTHORIZED);
  });

  it('should return empty history, paginate newest-first by cursor, and validate query inputs', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '1');
    const empty = await getNotifications(app, client.cookies).expect(HttpStatus.OK);

    expect(empty.body).toEqual({ items: [], nextCursor: null, total: 0 });
    await getUnreadNotificationsCount(app, client.cookies).expect(HttpStatus.OK, {
      unreadCount: 0,
    });
    await getNotifications(app, client.cookies, { limit: 100 }).expect(HttpStatus.OK);
    await getNotifications(app, client.cookies, { limit: 101 }).expect(HttpStatus.BAD_REQUEST);
    await getNotifications(app, client.cookies, { category: 'chat' }).expect(
      HttpStatus.BAD_REQUEST,
    );
    await patchNotificationRead(app, client.cookies, 'abc').expect(HttpStatus.BAD_REQUEST);

    const t1 = new Date('2026-11-01T10:00:00Z');
    const t2 = new Date('2026-11-01T11:00:00Z');
    const n1 = await insertNotificationRow(db, {
      userId: client.userId,
      category: NOTIFICATION_CATEGORY.ORDERS,
      eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
      title: 'T1',
      body: 'B1',
      createdAt: t1,
    });
    const n2 = await insertNotificationRow(db, {
      userId: client.userId,
      category: NOTIFICATION_CATEGORY.PAYMENTS,
      eventType: NOTIFICATION_EVENT_TYPE.PAYMENT_SUCCEEDED,
      title: 'T2',
      body: 'B2',
      createdAt: t2,
    });
    const n3 = await insertNotificationRow(db, {
      userId: client.userId,
      category: NOTIFICATION_CATEGORY.SUPPORT,
      eventType: NOTIFICATION_EVENT_TYPE.SUPPORT_TICKET_REPLY,
      title: 'T3',
      body: 'B3',
      createdAt: t2,
    });

    const page1 = await getNotifications(app, client.cookies, { limit: 2 }).expect(HttpStatus.OK);
    expect(page1.body.items.map((item: { notificationId: number }) => item.notificationId)).toEqual(
      [n3, n2],
    );
    expect(page1.body.nextCursor).toEqual(expect.any(String));
    expect(page1.body.total).toBe(3);

    const page2 = await getNotifications(app, client.cookies, {
      limit: 2,
      cursor: page1.body.nextCursor,
    }).expect(HttpStatus.OK);
    expect(page2.body.items.map((item: { notificationId: number }) => item.notificationId)).toEqual(
      [n1],
    );
    expect(page2.body.nextCursor).toBeNull();
  });

  it('should handle mark-one idempotency, preserve readAt, enforce ownership, and support mark-all', async () => {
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
    const b1 = await insertNotificationRow(db, {
      userId: bob.userId,
      category: NOTIFICATION_CATEGORY.ORDERS,
      eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
      title: 'B1',
      body: 'Body 3',
    });

    await getUnreadNotificationsCount(app, alice.cookies).expect(HttpStatus.OK, { unreadCount: 2 });
    const firstRead = await patchNotificationRead(app, alice.cookies, a1).expect(HttpStatus.OK);
    expect(firstRead.body.isRead).toBe(true);
    expect(firstRead.body.readAt).toEqual(expect.any(String));

    const repeatedRead = await patchNotificationRead(app, alice.cookies, a1).expect(HttpStatus.OK);
    expect(repeatedRead.body.readAt).toBe(firstRead.body.readAt);

    await patchNotificationRead(app, alice.cookies, b1).expect(HttpStatus.NOT_FOUND);
    await patchNotificationRead(app, alice.cookies, 999999).expect(HttpStatus.NOT_FOUND);
    await getUnreadNotificationsCount(app, alice.cookies).expect(HttpStatus.OK, { unreadCount: 1 });

    const allRead = await patchAllNotificationsRead(app, alice.cookies).expect(HttpStatus.OK);
    expect(allRead.body.updatedCount).toBe(1);
    const repeatAll = await patchAllNotificationsRead(app, alice.cookies).expect(HttpStatus.OK);
    expect(repeatAll.body.updatedCount).toBe(0);

    const rows = await listDbUserNotifications(db, alice.userId);
    const a1Row = rows.find((row) => row.notificationId === a1);
    const a2Row = rows.find((row) => row.notificationId === a2);
    expect(a1Row?.readAt?.toISOString()).toBe(firstRead.body.readAt);
    expect(a2Row?.readAt).not.toBeNull();
    await getUnreadNotificationsCount(app, bob.cookies).expect(HttpStatus.OK, { unreadCount: 1 });
  });
});
