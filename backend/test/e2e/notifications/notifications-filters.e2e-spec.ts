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
  getNotifications,
  getUnreadNotificationsCount,
  insertNotificationRow,
} from '@test/support/notifications';
import { createRoleSession } from '@test/support/profile';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('Notifications backend filtering, sorting, search and pagination (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => resetTestData(db));

  afterAll(async () => app.close());

  it('should filter by status, category, period, search, sort bidirectionally, and enforce role visibility', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '4');
    const admin = await createRoleSession(app, db, ROLE.ADMIN, '5');
    const nowMs = Date.now();
    const sameMoment = new Date(nowMs - 60_000);

    const nOld = await insertNotificationRow(db, {
      userId: client.userId,
      category: NOTIFICATION_CATEGORY.SUPPORT,
      eventType: NOTIFICATION_EVENT_TYPE.SUPPORT_TICKET_REPLY,
      title: 'Ответ поддержки',
      body: 'Подробности по старому тикету',
      payload: { ticketId: 9012 },
      createdAt: new Date(nowMs - 15 * DAY_MS),
      readAt: new Date(nowMs - 14 * DAY_MS),
    });
    const nSame1 = await insertNotificationRow(db, {
      userId: client.userId,
      category: NOTIFICATION_CATEGORY.ORDERS,
      eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
      title: 'Заказ оформлен',
      body: 'Курьер скоро будет назначен',
      payload: { orderId: 48213 },
      createdAt: sameMoment,
    });
    const nSame2 = await insertNotificationRow(db, {
      userId: client.userId,
      category: NOTIFICATION_CATEGORY.PAYMENTS,
      eventType: NOTIFICATION_EVENT_TYPE.PAYMENT_SUCCEEDED,
      title: 'Оплата прошла',
      body: 'Платёж подтверждён',
      payload: { orderId: 48213, paymentId: 11 },
      createdAt: sameMoment,
      readAt: new Date(nowMs - 30_000),
    });
    const nRecent = await insertNotificationRow(db, {
      userId: client.userId,
      category: NOTIFICATION_CATEGORY.ORDERS,
      eventType: NOTIFICATION_EVENT_TYPE.ORDER_IN_TRANSIT,
      title: 'Заказ в пути',
      body: 'Курьер уже рядом',
      payload: { orderId: 50001 },
      createdAt: new Date(nowMs - 10_000),
    });
    await insertNotificationRow(db, {
      userId: client.userId,
      category: NOTIFICATION_CATEGORY.OPERATIONS,
      eventType: NOTIFICATION_EVENT_TYPE.ORDER_MANUAL_ASSIGNMENT,
      title: 'Служебное событие менеджера',
      body: 'Не должно быть видно клиенту',
      createdAt: new Date(nowMs - 5_000),
      readAt: new Date(nowMs - 5_000),
    });
    await insertNotificationRow(db, {
      userId: admin.userId,
      category: NOTIFICATION_CATEGORY.ORDERS,
      eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
      title: 'Скрытая запись заказа',
      body: 'Админу доступна только безопасность',
      createdAt: new Date(nowMs - 5_000),
    });

    const ascPage1 = await getNotifications(app, client.cookies, {
      limit: 2,
      sort: 'createdAt:asc',
    }).expect(HttpStatus.OK);
    expect(
      ascPage1.body.items.map((item: { notificationId: number }) => item.notificationId),
    ).toEqual([nOld, nSame1]);
    expect(ascPage1.body.total).toBe(4);

    const ascPage2 = await getNotifications(app, client.cookies, {
      limit: 2,
      sort: 'createdAt:asc',
      cursor: ascPage1.body.nextCursor,
    }).expect(HttpStatus.OK);
    expect(
      ascPage2.body.items.map((item: { notificationId: number }) => item.notificationId),
    ).toEqual([nSame2, nRecent]);
    expect(ascPage2.body.nextCursor).toBeNull();

    await getNotifications(app, client.cookies, {
      limit: 2,
      sort: 'createdAt:desc',
      cursor: ascPage1.body.nextCursor,
    }).expect(HttpStatus.BAD_REQUEST);

    const unreadOrdersToday = await getNotifications(app, client.cookies, {
      status: 'unread',
      category: 'orders',
      period: 'today',
    }).expect(HttpStatus.OK);
    expect(
      unreadOrdersToday.body.items.map((item: { notificationId: number }) => item.notificationId),
    ).toEqual([nRecent, nSame1]);

    const searchByNumero = await getNotifications(app, client.cookies, { q: '№48213' }).expect(
      HttpStatus.OK,
    );
    expect(searchByNumero.body.total).toBe(2);
    const searchPage1 = await getNotifications(app, client.cookies, {
      q: '#48213',
      limit: 1,
    }).expect(HttpStatus.OK);
    expect(searchPage1.body.total).toBe(2);
    expect(searchPage1.body.items[0].notificationId).toBe(nSame2);
    const searchPage2 = await getNotifications(app, client.cookies, {
      q: '#48213',
      limit: 1,
      cursor: searchPage1.body.nextCursor,
    }).expect(HttpStatus.OK);
    expect(searchPage2.body.items[0].notificationId).toBe(nSame1);

    const byTicket = await getNotifications(app, client.cookies, { q: '9012' }).expect(
      HttpStatus.OK,
    );
    expect(
      byTicket.body.items.map((item: { notificationId: number }) => item.notificationId),
    ).toEqual([nOld]);

    const adminList = await getNotifications(app, admin.cookies).expect(HttpStatus.OK);
    expect(adminList.body.items).toEqual([]);

    const foreignCat = await getNotifications(app, client.cookies, {
      category: NOTIFICATION_CATEGORY.REVIEWS,
    }).expect(HttpStatus.OK);
    expect(foreignCat.body).toEqual({ items: [], nextCursor: null, total: 0 });
    await getUnreadNotificationsCount(app, client.cookies).expect(HttpStatus.OK, {
      unreadCount: 2,
    });
    await getUnreadNotificationsCount(app, admin.cookies).expect(HttpStatus.OK, { unreadCount: 0 });
  });
});
