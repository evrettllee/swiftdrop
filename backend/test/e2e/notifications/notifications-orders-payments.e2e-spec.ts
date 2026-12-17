import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orders } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { OrderDispatchService } from '@/modules/assignment/services/order-dispatch.service';
import { addCourierSession, insertBareCouriers, insertOffer } from '@test/support/assignment';
import { AUTO_SEARCH_TIMEOUT_MS } from '@/common/constants/orders.constants';
import { ORDER_OFFER_STATUS } from '@/common/enums/order-offer-status.enum';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import {
  assignOrder,
  CAR,
  COURIER_ACCOUNT,
  placeCourierAt,
  putAvailability,
  SECOND_COURIER_ACCOUNT,
} from '@test/support/couriers';
import { MINSK_PICKUP, ROUTE, VALID_ORDER } from '@test/support/fixtures';
import {
  postAssign,
  postManagerCancel,
  postReassign,
  postRestartAssignment,
} from '@test/support/manager-assignment';
import {
  completeOfferDeliveryFlow,
  findUserIdByEmail,
  listDbUserNotifications,
} from '@test/support/notifications';
import { cancelOrder, placeOrders, postOrder, setOrderStatus } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';
import { createRoleSession } from '@test/support/profile';

const TEST_DELIVERY_OTP = '4821';
const PAST_SEARCH_MS = AUTO_SEARCH_TIMEOUT_MS + 60_000;

describe('Order, assignment, delivery, and cancellation notifications (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  const getRoute = jest.fn();

  beforeAll(async () => {
    app = await createTestApp([{ token: OsrmService, useValue: { getRoute } }]);
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    getRoute.mockResolvedValue({ ...ROUTE, points: [MINSK_PICKUP, MINSK_PICKUP] });
  });

  afterAll(async () => {
    await app.close();
  });

  it('should persist offer, assignment, manual-assign round 1 & 2, delivery, and cancellation notifications', async () => {
    const client = await registerUser(app);
    const manager = await createRoleSession(app, db, ROLE.MANAGER, '1');
    const courier1 = await addCourierSession(app, db, COURIER_ACCOUNT, CAR, MINSK_PICKUP);
    const courier1UserId = await findUserIdByEmail(db, COURIER_ACCOUNT.email);

    const { body: firstOrder } = await postOrder(app, client.cookies, VALID_ORDER).expect(
      HttpStatus.CREATED,
    );
    await setOrderStatus(db, firstOrder.orderId, ORDER_STATUS.CONFIRMED);
    await app.get(OrderDispatchService).dispatch(firstOrder.orderId);

    const courierOffers = await listDbUserNotifications(db, courier1UserId);
    expect(courierOffers[0].eventType).toBe(NOTIFICATION_EVENT_TYPE.ORDER_OFFER_RECEIVED);
    await completeOfferDeliveryFlow(
      app,
      db,
      courier1.cookies,
      firstOrder.orderId,
      courierOffers[0].payload.offerId ?? 0,
      TEST_DELIVERY_OTP,
    );

    const courier2 = await addCourierSession(app, db, SECOND_COURIER_ACCOUNT, CAR, MINSK_PICKUP);
    const courier2UserId = await findUserIdByEmail(db, SECOND_COURIER_ACCOUNT.email);
    const [secondOrderId, thirdOrderId] = await placeOrders(app, client.cookies, 2);

    await setOrderStatus(db, secondOrderId, ORDER_STATUS.CONFIRMED);
    for (const bareId of await insertBareCouriers(db, 5)) {
      await insertOffer(db, secondOrderId, bareId, { status: ORDER_OFFER_STATUS.DECLINED });
    }
    await putAvailability(app, courier1.cookies, { isAvailable: false }).expect(HttpStatus.OK);
    await putAvailability(app, courier2.cookies, { isAvailable: false }).expect(HttpStatus.OK);
    await app.get(OrderDispatchService).dispatch(secondOrderId);

    await putAvailability(app, courier1.cookies, { isAvailable: true }).expect(HttpStatus.OK);
    await putAvailability(app, courier2.cookies, { isAvailable: true }).expect(HttpStatus.OK);
    await placeCourierAt(db, courier1.courierProfileId, MINSK_PICKUP);
    await placeCourierAt(db, courier2.courierProfileId, MINSK_PICKUP);
    await postAssign(app, manager.cookies, secondOrderId, courier1.courierProfileId).expect(
      HttpStatus.OK,
    );
    await postReassign(app, manager.cookies, secondOrderId, {
      courierId: courier2.courierProfileId,
      expectedCourierId: courier1.courierProfileId,
      reason: 'Передача',
    }).expect(HttpStatus.OK);
    await postRestartAssignment(app, manager.cookies, secondOrderId, {
      expectedCourierId: courier2.courierProfileId,
      reason: 'Перезапуск',
    }).expect(HttpStatus.OK);
    const expiredSearchAt = new Date(Date.now() - PAST_SEARCH_MS);
    await db
      .update(orders)
      .set({ paidAt: expiredSearchAt, confirmedAt: expiredSearchAt })
      .where(eq(orders.orderId, secondOrderId));
    await putAvailability(app, courier1.cookies, { isAvailable: false }).expect(HttpStatus.OK);
    await putAvailability(app, courier2.cookies, { isAvailable: false }).expect(HttpStatus.OK);
    await app.get(OrderDispatchService).dispatch(secondOrderId);
    await postManagerCancel(app, manager.cookies, secondOrderId, {
      reason: 'Отмена менеджером',
    }).expect(HttpStatus.OK);

    await putAvailability(app, courier1.cookies, { isAvailable: true }).expect(HttpStatus.OK);
    await assignOrder(db, thirdOrderId, courier1.courierProfileId, ORDER_STATUS.COURIER_ASSIGNED);
    await cancelOrder(app, client.cookies, thirdOrderId).expect(HttpStatus.OK);

    const managerOps = (await listDbUserNotifications(db, manager.userId)).filter(
      (row) => row.category === NOTIFICATION_CATEGORY.OPERATIONS,
    );
    expect(managerOps).toHaveLength(2);
    expect(
      (await listDbUserNotifications(db, courier2UserId)).map((row) => row.eventType),
    ).toContain(NOTIFICATION_EVENT_TYPE.ORDER_UNASSIGNED);
    const clientNotes = await listDbUserNotifications(db, client.body.user.userId);
    expect(clientNotes.map((row) => row.eventType)).toEqual(
      expect.arrayContaining([
        NOTIFICATION_EVENT_TYPE.ORDER_COURIER_ASSIGNED,
        NOTIFICATION_EVENT_TYPE.ORDER_PICKED_UP,
        NOTIFICATION_EVENT_TYPE.ORDER_IN_TRANSIT,
        NOTIFICATION_EVENT_TYPE.ORDER_DELIVERED,
        NOTIFICATION_EVENT_TYPE.ORDER_CANCELLED,
      ]),
    );
    expect(clientNotes.every((row) => row.body.includes('№') && !/#\d+/.test(row.body))).toBe(true);
    expect(
      (await listDbUserNotifications(db, courier1UserId)).map((row) => row.eventType),
    ).toContain(NOTIFICATION_EVENT_TYPE.ORDER_CANCELLED);
  });
});
