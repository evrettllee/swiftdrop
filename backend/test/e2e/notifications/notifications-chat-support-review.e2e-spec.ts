import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { sql } from 'drizzle-orm';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { SOCKET_EVENTS } from '@/modules/realtime/constants/socket-events.constants';
import { createTestApp } from '@test/support/app';
import {
  assignCourier,
  getChatHistory,
  markChatRead,
  OpenSockets,
  placeConfirmedOrder,
  sendChatMessage,
} from '@test/support/chat';
import { COURIER_ACCOUNT, SECOND_COURIER_ACCOUNT } from '@test/support/couriers';
import { findUserIdByEmail, listDbUserNotifications } from '@test/support/notifications';
import { resetServiceArea } from '@test/support/pricing';
import { createRoleSession } from '@test/support/profile';
import { deliverOrderAsCourier, submitReview } from '@test/support/reviews';
import { joinOrderRoom, listenTestApp, waitForEvent } from '@test/support/sockets';
import { patchMySettings } from '@test/support/user-settings';

describe('Order chat realtime delivery without persistent notifications and review notifications (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  const getRoute = jest.fn();

  beforeAll(async () => {
    app = await createTestApp([{ token: OsrmService, useValue: { getRoute } }]);
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should persist chat messages, emit realtime chat events, keep read state operational, and never create persistent chat notifications', async () => {
    const baseUrl = await listenTestApp(app);
    const sockets = new OpenSockets();
    const client = await createRoleSession(app, db, ROLE.CLIENT, '1');
    const orderId = await placeConfirmedOrder(app, db, client.cookies);
    const courier = await assignCourier(app, db, orderId, COURIER_ACCOUNT);
    const courierUserId = await findUserIdByEmail(db, COURIER_ACCOUNT.email);
    const clientNotificationsBefore = (await listDbUserNotifications(db, client.userId)).length;
    const courierNotificationsBefore = (await listDbUserNotifications(db, courierUserId)).length;

    await patchMySettings(app, client.cookies)
      .send({ notifications: { chat: false } })
      .expect(HttpStatus.BAD_REQUEST);

    const courierSocket = await sockets.connect(baseUrl, courier.cookies);
    await joinOrderRoom(courierSocket, { orderId });
    const messagePromise = waitForEvent<{ orderId: number; message: { messageId: number } }>(
      courierSocket,
      SOCKET_EVENTS.MESSAGE_NEW,
    );

    try {
      const firstMsg = await sendChatMessage(app, client.cookies, orderId, {
        content: 'Код домофона 7788',
      }).expect(HttpStatus.CREATED);
      const messageId = firstMsg.body.message.messageId;
      const incoming = await messagePromise;
      expect(incoming.orderId).toBe(orderId);
      expect(incoming.message.messageId).toBe(messageId);

      const courierMsg = await sendChatMessage(app, courier.cookies, orderId, {
        content: 'Стою у двери',
      }).expect(HttpStatus.CREATED);
      expect(courierMsg.body.message.messageId).toBeGreaterThan(0);

      expect(await listDbUserNotifications(db, client.userId)).toHaveLength(
        clientNotificationsBefore,
      );
      expect(await listDbUserNotifications(db, courierUserId)).toHaveLength(
        courierNotificationsBefore,
      );

      await markChatRead(app, courier.cookies, orderId, { upToMessageId: messageId }).expect(
        HttpStatus.OK,
      );
      const history = await getChatHistory(app, courier.cookies, orderId).expect(HttpStatus.OK);
      expect(history.body.items.length).toBeGreaterThanOrEqual(2);

      const enumRows = await db.execute<{ enumlabel: string }>(
        sql`SELECT enumlabel FROM pg_enum e JOIN pg_type t ON e.enumtypid = t.oid WHERE t.typname = 'notification_category' ORDER BY enumsortorder`,
      );
      expect(enumRows.rows.map((row) => row.enumlabel)).toEqual([
        NOTIFICATION_CATEGORY.ORDERS,
        NOTIFICATION_CATEGORY.PAYMENTS,
        NOTIFICATION_CATEGORY.SUPPORT,
        NOTIFICATION_CATEGORY.REVIEWS,
        NOTIFICATION_CATEGORY.OPERATIONS,
        NOTIFICATION_CATEGORY.SECURITY,
      ]);
    } finally {
      sockets.closeAll();
    }
  });

  it('should notify courier on review without exposing client identity', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '3');
    const orderId = await placeConfirmedOrder(app, db, client.cookies);
    const courier = await assignCourier(app, db, orderId, SECOND_COURIER_ACCOUNT);
    const courierUserId = await findUserIdByEmail(db, SECOND_COURIER_ACCOUNT.email);

    await deliverOrderAsCourier(app, db, courier.courierProfileId, courier.cookies, orderId);
    const reviewRes = await submitReview(app, client.cookies, orderId, {
      rating: 5,
      comment: 'Быстро и аккуратно',
    }).expect(HttpStatus.CREATED);

    const courierReviews = (await listDbUserNotifications(db, courierUserId)).filter(
      (row) => row.eventType === NOTIFICATION_EVENT_TYPE.REVIEW_RECEIVED,
    );
    expect(courierReviews).toHaveLength(1);
    expect(courierReviews[0].category).toBe(NOTIFICATION_CATEGORY.REVIEWS);
    expect(courierReviews[0].payload).toEqual({ orderId, reviewId: reviewRes.body.reviewId });
    expect(courierReviews[0].body).not.toContain(client.email);
    expect(courierReviews[0].body).not.toContain('Быстро и аккуратно');
  });
});
