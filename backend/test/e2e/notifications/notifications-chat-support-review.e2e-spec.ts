import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { NotificationsService } from '@/modules/notifications/services/notifications.service';
import { createTestApp } from '@test/support/app';
import {
  assignCourier,
  markChatRead,
  placeConfirmedOrder,
  sendChatMessage,
} from '@test/support/chat';
import { COURIER_ACCOUNT, SECOND_COURIER_ACCOUNT } from '@test/support/couriers';
import {
  findUserIdByEmail,
  listDbUserNotifications,
  patchNotificationRead,
} from '@test/support/notifications';
import { resetServiceArea } from '@test/support/pricing';
import { createRoleSession } from '@test/support/profile';
import { deliverOrderAsCourier, submitReview } from '@test/support/reviews';
import { patchMySettings } from '@test/support/user-settings';

describe('Persistent chat and review notifications (e2e)', () => {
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

  it('should persist order chat notifications without body leak, deduplicate by key, and keep chat read state separate', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '1');
    const orderId = await placeConfirmedOrder(app, db, client.cookies);
    const courier = await assignCourier(app, db, orderId, COURIER_ACCOUNT);
    const courierUserId = await findUserIdByEmail(db, COURIER_ACCOUNT.email);

    const secretText = 'Код домофона 7788';
    const firstMsg = await sendChatMessage(app, client.cookies, orderId, {
      content: secretText,
    }).expect(HttpStatus.CREATED);
    const messageId = firstMsg.body.message.messageId;
    await db.transaction((tx) =>
      app.get(NotificationsService).createInTx(tx, {
        userId: courierUserId,
        category: NOTIFICATION_CATEGORY.CHAT,
        eventType: NOTIFICATION_EVENT_TYPE.ORDER_CHAT_MESSAGE,
        title: 'Dup',
        body: 'Dup',
        payload: { orderId, messageId },
        eventKey: `chat_message:${messageId}`,
      }),
    );

    expect(await listDbUserNotifications(db, client.userId)).toHaveLength(0);
    const courierNotes = await listDbUserNotifications(db, courierUserId);
    expect(courierNotes).toHaveLength(1);
    expect(courierNotes[0].category).toBe(NOTIFICATION_CATEGORY.CHAT);
    expect(courierNotes[0].eventType).toBe(NOTIFICATION_EVENT_TYPE.ORDER_CHAT_MESSAGE);
    expect(courierNotes[0].body).not.toContain(secretText);
    expect(courierNotes[0].payload).toEqual({ orderId, messageId });

    await patchMySettings(app, client.cookies)
      .send({ notifications: { chat: false } })
      .expect(HttpStatus.OK);
    const courierMsg = await sendChatMessage(app, courier.cookies, orderId, {
      content: 'Стою у двери',
    }).expect(HttpStatus.CREATED);
    expect(await listDbUserNotifications(db, client.userId)).toHaveLength(0);

    await markChatRead(app, courier.cookies, orderId, { upToMessageId: messageId }).expect(
      HttpStatus.OK,
    );
    expect((await listDbUserNotifications(db, courierUserId))[0].readAt).toBeNull();
    await patchNotificationRead(app, courier.cookies, courierNotes[0].notificationId).expect(
      HttpStatus.OK,
    );
    expect(courierMsg.body.message.messageId).toBeGreaterThan(0);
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
