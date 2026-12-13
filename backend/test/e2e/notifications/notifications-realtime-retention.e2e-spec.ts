import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ROLE } from '@/common/enums/role.enum';
import { TICKET_TOPIC } from '@/common/enums/support-ticket.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { NotificationRetentionService } from '@/modules/notifications/services/notification-retention.service';
import { SOCKET_EVENTS } from '@/modules/realtime/constants/socket-events.constants';
import { RealtimeEventsService } from '@/modules/realtime/services/realtime-events.service';
import { createAdmin } from '@test/support/admin';
import { deleteAdminUser } from '@test/support/admin-access';
import { createTestApp } from '@test/support/app';
import {
  insertNotificationRow,
  listDbUserNotifications,
  patchAllNotificationsRead,
  patchNotificationRead,
} from '@test/support/notifications';
import { resetServiceArea } from '@test/support/pricing';
import { createRoleSession } from '@test/support/profile';
import { connectAppSocket, listenTestApp, waitForEvent } from '@test/support/sockets';
import { postStaffMessage, postTicket } from '@test/support/support-tickets';

const OLD_READ_DAYS = 95;
const RECENT_READ_DAYS = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

describe('Realtime notification isolation, 90-day retention, and deletion (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  const getRoute = jest.fn();

  beforeAll(async () => {
    app = await createTestApp([{ token: OsrmService, useValue: { getRoute } }]);
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => resetServiceArea(db, getRoute));

  afterAll(async () => app.close());

  it('should stream realtime events to owner room only and keep DB records on socket emit failure', async () => {
    const baseUrl = await listenTestApp(app);
    const client = await createRoleSession(app, db, ROLE.CLIENT, '1');
    const bystander = await createRoleSession(app, db, ROLE.CLIENT, '2');
    const manager = await createRoleSession(app, db, ROLE.MANAGER, '1');
    const ticketRes = await postTicket(app, client.cookies, {
      topic: TICKET_TOPIC.OTHER,
      subject: 'Вопрос',
      message: 'Помогите пожалуйста',
    }).expect(HttpStatus.CREATED);
    const ticketId = ticketRes.body.id;

    const clientSocket = await connectAppSocket(baseUrl, client.cookies);
    const bystanderSocket = await connectAppSocket(baseUrl, bystander.cookies);
    let bystanderReceived = false;
    bystanderSocket.on(SOCKET_EVENTS.NOTIFICATION_NEW, () => {
      bystanderReceived = true;
    });

    try {
      const incomingPromise = waitForEvent<{
        notification: { notificationId: number; eventType: string };
      }>(clientSocket, SOCKET_EVENTS.NOTIFICATION_NEW);
      await postStaffMessage(app, manager.cookies, ticketId, 'Первый ответ').expect(
        HttpStatus.CREATED,
      );
      const incoming = await incomingPromise;
      expect(incoming.notification.eventType).toBe(NOTIFICATION_EVENT_TYPE.SUPPORT_TICKET_REPLY);
      expect(bystanderReceived).toBe(false);

      const readPromise = waitForEvent<{ notificationId: number; readAt: string }>(
        clientSocket,
        SOCKET_EVENTS.NOTIFICATION_READ,
      );
      await patchNotificationRead(app, client.cookies, incoming.notification.notificationId).expect(
        HttpStatus.OK,
      );
      expect((await readPromise).notificationId).toBe(incoming.notification.notificationId);

      await insertNotificationRow(db, {
        userId: client.userId,
        category: NOTIFICATION_CATEGORY.ORDERS,
        eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
        title: 'Read all',
        body: 'Test',
      });
      const readAllPromise = waitForEvent<{ updatedCount: number }>(
        clientSocket,
        SOCKET_EVENTS.NOTIFICATION_READ_ALL,
      );
      await patchAllNotificationsRead(app, client.cookies).expect(HttpStatus.OK);
      expect((await readAllPromise).updatedCount).toBe(1);

      jest.spyOn(app.get(RealtimeEventsService), 'toUser').mockImplementationOnce(() => {
        throw new Error('socket error');
      });
      await postStaffMessage(app, manager.cookies, ticketId, 'Второй ответ').expect(
        HttpStatus.CREATED,
      );
      expect((await listDbUserNotifications(db, client.userId)).length).toBeGreaterThanOrEqual(3);
    } finally {
      clientSocket.close();
      bystanderSocket.close();
    }
  });

  it('should purge only 90-day read notifications and remove user notifications on deletion', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '3');
    const bystander = await createRoleSession(app, db, ROLE.CLIENT, '4');
    const admin = await createAdmin(app, db);

    const oldReadId = await insertNotificationRow(db, {
      userId: client.userId,
      category: NOTIFICATION_CATEGORY.ORDERS,
      eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
      title: 'Old',
      body: 'Expired',
      readAt: new Date(Date.now() - OLD_READ_DAYS * DAY_MS),
    });
    const recentReadId = await insertNotificationRow(db, {
      userId: client.userId,
      category: NOTIFICATION_CATEGORY.ORDERS,
      eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
      title: 'Recent',
      body: 'Keep',
      readAt: new Date(Date.now() - RECENT_READ_DAYS * DAY_MS),
    });
    const unreadId = await insertNotificationRow(db, {
      userId: client.userId,
      category: NOTIFICATION_CATEGORY.ORDERS,
      eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
      title: 'Unread',
      body: 'Old unread',
      createdAt: new Date(Date.now() - OLD_READ_DAYS * DAY_MS),
    });
    const bystanderNoteId = await insertNotificationRow(db, {
      userId: bystander.userId,
      category: NOTIFICATION_CATEGORY.ORDERS,
      eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
      title: 'Other',
      body: 'Keep',
    });

    const retention = app.get(NotificationRetentionService);
    expect(await retention.purgeExpiredReadNotifications()).toBe(1);
    expect(await retention.purgeExpiredReadNotifications()).toBe(0);

    const clientIdsAfterPurge = (await listDbUserNotifications(db, client.userId)).map(
      (row) => row.notificationId,
    );
    expect(clientIdsAfterPurge).not.toContain(oldReadId);
    expect(clientIdsAfterPurge).toEqual(expect.arrayContaining([recentReadId, unreadId]));

    await deleteAdminUser(app, admin, client.userId).expect(HttpStatus.OK);
    expect(await listDbUserNotifications(db, client.userId)).toHaveLength(0);
    expect(
      (await listDbUserNotifications(db, bystander.userId)).map((row) => row.notificationId),
    ).toEqual([bystanderNoteId]);
  });
});
