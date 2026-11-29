import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import { TICKET_TOPIC } from '@/common/enums/support-ticket.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { NotificationsService } from '@/modules/notifications/services/notifications.service';
import { buildSecurityNotificationInput } from '@/modules/notifications/utils/security-notification';
import { deleteAdminUser, postBlock } from '@test/support/admin-access';
import { createAdmin } from '@test/support/admin';
import { createTestApp } from '@test/support/app';
import { assignCourier, sendChatMessage } from '@test/support/chat';
import { createCourier } from '@test/support/couriers';
import { VALID_ORDER } from '@test/support/fixtures';
import { listDbUserNotifications } from '@test/support/notifications';
import { postOrder, setOrderStatus } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';
import { createRoleSession } from '@test/support/profile';
import { deliverOrderAsCourier, submitReview } from '@test/support/reviews';
import { postTicket } from '@test/support/support-tickets';
import { patchMySettings } from '@test/support/user-settings';

describe('Notification preferences, offline accumulation, and mandatory security (e2e)', () => {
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

  it('should respect disabled categories per role, ignore soundEnabled, and toggle back on cleanly', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '1');
    const manager = await createRoleSession(app, db, ROLE.MANAGER, '1');

    await patchMySettings(app, client.cookies)
      .send({ notifications: { chat: false, orders: false }, soundEnabled: false })
      .expect(HttpStatus.OK);
    await patchMySettings(app, manager.cookies)
      .send({ notifications: { support: false }, soundEnabled: false })
      .expect(HttpStatus.OK);

    const { body: createdOrder } = await postOrder(app, client.cookies, VALID_ORDER).expect(
      HttpStatus.CREATED,
    );
    await setOrderStatus(db, createdOrder.orderId, ORDER_STATUS.CONFIRMED);
    const courier = await assignCourier(app, db, createdOrder.orderId);

    await sendChatMessage(app, courier.cookies, createdOrder.orderId, {
      content: 'Disabled chat test',
    }).expect(HttpStatus.CREATED);
    expect(await listDbUserNotifications(db, client.userId)).toHaveLength(0);

    await postTicket(app, client.cookies, {
      topic: TICKET_TOPIC.OTHER,
      subject: 'Помощь',
      message: 'Нужна помощь',
    }).expect(HttpStatus.CREATED);
    expect(await listDbUserNotifications(db, manager.userId)).toHaveLength(0);

    await patchMySettings(app, client.cookies)
      .send({ notifications: { chat: true } })
      .expect(HttpStatus.OK);
    await sendChatMessage(app, courier.cookies, createdOrder.orderId, {
      content: 'Enabled chat test',
    }).expect(HttpStatus.CREATED);

    const afterReenable = await listDbUserNotifications(db, client.userId);
    expect(afterReenable).toHaveLength(1);
    expect(afterReenable[0].eventType).toBe(NOTIFICATION_EVENT_TYPE.ORDER_CHAT_MESSAGE);

    await deliverOrderAsCourier(
      app,
      db,
      courier.courierProfileId,
      courier.cookies,
      createdOrder.orderId,
    );
    await submitReview(app, client.cookies, createdOrder.orderId, {
      rating: 5,
      comment: 'Отлично',
    }).expect(HttpStatus.CREATED);
    expect(await listDbUserNotifications(db, client.userId)).toHaveLength(1);
  });

  it('should exclude blocked, deleted, and missing recipients while enforcing mandatory security notifications', async () => {
    const admin = await createAdmin(app, db);
    const activeClient = await createRoleSession(app, db, ROLE.CLIENT, '2');
    const blockedClient = await createRoleSession(app, db, ROLE.CLIENT, '3');
    const deletedClient = await createRoleSession(app, db, ROLE.CLIENT, '4');

    await patchMySettings(app, activeClient.cookies)
      .send({
        notifications: { orders: false, payments: false, chat: false, support: false },
        soundEnabled: false,
      })
      .expect(HttpStatus.OK);
    await postBlock(app, admin, blockedClient.userId).expect(HttpStatus.OK);
    await deleteAdminUser(app, admin, deletedClient.userId).expect(HttpStatus.OK);

    const notificationsService = app.get(NotificationsService);
    const courierCookies = await createCourier(app, db);
    expect(courierCookies).toBeTruthy();

    await db.transaction(async (tx) => {
      await notificationsService.createManyInTx(tx, [
        buildSecurityNotificationInput(
          activeClient.userId,
          NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_CHANGED,
        ),
        buildSecurityNotificationInput(
          blockedClient.userId,
          NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_CHANGED,
        ),
        buildSecurityNotificationInput(
          deletedClient.userId,
          NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_CHANGED,
        ),
        {
          userId: 99999999,
          category: NOTIFICATION_CATEGORY.ORDERS,
          eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
          title: 'Missing',
          body: 'Missing user',
          eventKey: 'missing_user_1',
        },
      ]);
    });

    const activeRows = await listDbUserNotifications(db, activeClient.userId);
    expect(activeRows).toHaveLength(1);
    expect(activeRows[0].category).toBe(NOTIFICATION_CATEGORY.SECURITY);
    expect(await listDbUserNotifications(db, blockedClient.userId)).toHaveLength(0);
    expect(await listDbUserNotifications(db, deletedClient.userId)).toHaveLength(0);
  });
});
