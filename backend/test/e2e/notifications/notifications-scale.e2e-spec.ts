import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { notifications } from '@/database/schema';
import { createTestApp } from '@test/support/app';
import { resetTestData } from '@test/support/database';
import { getNotifications, getUnreadNotificationsCount } from '@test/support/notifications';
import { createRoleSession } from '@test/support/profile';

describe('Notifications large history scaling and cursor pagination (e2e)', () => {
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

  it('should paginate, search, and filter 1050 notifications without losing cursor alignment or unread accuracy', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '2');
    const baseMs = Date.now() - 2 * 60 * 60 * 1000;
    const totalRows = 1050;
    const unreadRows = 350;

    await db.insert(notifications).values(
      Array.from({ length: totalRows }, (_, index) => {
        const isTarget = index % 10 === 0;
        const isUnread = index < unreadRows;

        return {
          userId: client.userId,
          category: isTarget ? NOTIFICATION_CATEGORY.PAYMENTS : NOTIFICATION_CATEGORY.ORDERS,
          eventType: isTarget
            ? NOTIFICATION_EVENT_TYPE.PAYMENT_SUCCEEDED
            : NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
          title: isTarget ? `Оплата заказа №${7000 + index}` : `Обновление №${index}`,
          body: `Массовая проверка истории ${index}`,
          payload: { orderId: 7000 + index },
          createdAt: new Date(baseMs + index * 1000),
          readAt: isUnread ? null : new Date(baseMs + index * 1000 + 500),
        };
      }),
    );

    await getUnreadNotificationsCount(app, client.cookies).expect(HttpStatus.OK, {
      unreadCount: unreadRows,
    });

    const filteredPage1 = await getNotifications(app, client.cookies, {
      status: 'unread',
      category: NOTIFICATION_CATEGORY.PAYMENTS,
      period: '7d',
      sort: 'createdAt:asc',
      limit: 20,
    }).expect(HttpStatus.OK);

    expect(filteredPage1.body.total).toBe(35);
    expect(filteredPage1.body.items).toHaveLength(20);
    expect(filteredPage1.body.nextCursor).toEqual(expect.any(String));

    const filteredPage2 = await getNotifications(app, client.cookies, {
      status: 'unread',
      category: NOTIFICATION_CATEGORY.PAYMENTS,
      period: '7d',
      sort: 'createdAt:asc',
      limit: 20,
      cursor: filteredPage1.body.nextCursor,
    }).expect(HttpStatus.OK);

    expect(filteredPage2.body.items).toHaveLength(15);
    expect(filteredPage2.body.nextCursor).toBeNull();

    const combinedIds = [
      ...filteredPage1.body.items.map((item: { notificationId: number }) => item.notificationId),
      ...filteredPage2.body.items.map((item: { notificationId: number }) => item.notificationId),
    ];
    expect(new Set(combinedIds).size).toBe(35);

    const searchResult = await getNotifications(app, client.cookies, { q: '7200' }).expect(
      HttpStatus.OK,
    );
    expect(searchResult.body.total).toBe(1);
    expect(searchResult.body.items[0].payload).toEqual({ orderId: 7200 });
  });
});
