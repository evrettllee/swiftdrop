import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq, sql } from 'drizzle-orm';
import {
  AUTO_SEARCH_TIMEOUT_MS,
  MANUAL_ASSIGNMENT_DEADLINE_MS,
} from '@/common/constants/orders.constants';
import { ORDER_OFFER_STATUS } from '@/common/enums/order-offer-status.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orderOffers, orders, orderStatusHistory } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import {
  COURIER_OFFERS_ROUTES,
  OFFER_ID_ROUTE_PARAM,
} from '@/modules/assignment/constants/assignment.constants';
import { AssignmentRoundService } from '@/modules/assignment/services/assignment-round.service';
import { OrderDispatchService } from '@/modules/assignment/services/order-dispatch.service';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { createTestApp } from '@test/support/app';
import { addCourierSession } from '@test/support/assignment';
import { COOKIE_HEADER, registerUser } from '@test/support/auth';
import { assignOrder, CAR, COURIER_ACCOUNT } from '@test/support/couriers';
import { markPaidConfirmedOrder } from '@test/support/expiration';
import { MINSK_PICKUP, ROUTE } from '@test/support/fixtures';
import { postApi } from '@test/support/http';
import { createManager } from '@test/support/manager';
import { postAssign, postRestartAssignment } from '@test/support/manager-assignment';
import { type Cookies, placeOrders, readOrderStatus, setOrderStatus } from '@test/support/orders';
import { createGatewayMock, resetGatewayMock } from '@test/support/payments';
import { resetServiceArea } from '@test/support/pricing';

describe('Order assignment deadline concurrency edge cases (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let rounds: AssignmentRoundService;
  let clientCookies: Cookies;
  let manager: string;
  let courier: { courierProfileId: number; cookies: string };
  let orderId: number;
  const getRoute = jest.fn();
  const isAvailable = jest.fn(() => true);
  const gateway = createGatewayMock();

  beforeAll(async () => {
    app = await createTestApp([
      { token: OsrmService, useValue: { getRoute, isAvailable } },
      { token: PaymentGateway, useValue: gateway },
    ]);
    db = app.get<Database>(DRIZZLE);
    rounds = app.get(AssignmentRoundService);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    resetGatewayMock(gateway);
    isAvailable.mockReturnValue(true);
    ({ cookies: clientCookies } = await registerUser(app));
    manager = await createManager(app, db);
    courier = await addCourierSession(app, db, COURIER_ACCOUNT, CAR, MINSK_PICKUP);
    [orderId] = await placeOrders(app, clientCookies, 1);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should reject late assign and late restart when row lock wait pushes past the deadline (2A/2D)', async () => {
    const almostExpired = new Date(Date.now() - MANUAL_ASSIGNMENT_DEADLINE_MS + 150);
    await markPaidConfirmedOrder(db, orderId, almostExpired);
    await assignOrder(db, orderId, courier.courierProfileId, ORDER_STATUS.COURIER_ASSIGNED);
    const historyBefore = await db
      .select()
      .from(orderStatusHistory)
      .where(eq(orderStatusHistory.orderId, orderId));

    const holdLock = db.transaction(async (tx) => {
      await tx.select().from(orders).where(eq(orders.orderId, orderId)).for('update');
      await tx.execute(sql`select pg_sleep(0.35)`);
    });
    const restartPromise = postRestartAssignment(app, manager, orderId, {
      expectedCourierId: courier.courierProfileId,
    });
    const [, restartRes] = await Promise.all([holdLock, restartPromise]);

    expect(restartRes.status).toBe(HttpStatus.CONFLICT);
    expect(await readOrderStatus(db, orderId)).toBe(ORDER_STATUS.COURIER_ASSIGNED);
    const [order] = await db.select().from(orders).where(eq(orders.orderId, orderId));
    expect(order.courierId).toBe(courier.courierProfileId);
    expect(
      await db.select().from(orderStatusHistory).where(eq(orderStatusHistory.orderId, orderId)),
    ).toHaveLength(historyBefore.length);

    const [waitingId] = await placeOrders(app, clientCookies, 1);
    await markPaidConfirmedOrder(
      db,
      waitingId,
      new Date(Date.now() - MANUAL_ASSIGNMENT_DEADLINE_MS + 150),
    );
    await setOrderStatus(db, waitingId, ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT);
    const holdWaitLock = db.transaction(async (tx) => {
      await tx.select().from(orders).where(eq(orders.orderId, waitingId)).for('update');
      await tx.execute(sql`select pg_sleep(0.35)`);
    });
    const [, assignRes] = await Promise.all([
      holdWaitLock,
      postAssign(app, manager, waitingId, courier.courierProfileId),
    ]);
    expect(assignRes.status).toBe(HttpStatus.CONFLICT);
  });

  it('should expire a pre-10m offer at its TTL and transition immediately to manual without another offer (2B)', async () => {
    const nineFiftyFive = new Date(Date.now() - (AUTO_SEARCH_TIMEOUT_MS - 5000));
    await markPaidConfirmedOrder(db, orderId, nineFiftyFive);

    await rounds.run();
    const [offer] = await db.select().from(orderOffers).where(eq(orderOffers.orderId, orderId));
    expect(offer.status).toBe(ORDER_OFFER_STATUS.PENDING);

    await rounds.run(new Date(offer.expiresAt.getTime() + 1000));
    const [closedOffer] = await db
      .select()
      .from(orderOffers)
      .where(eq(orderOffers.orderId, orderId));
    expect(closedOffer.status).toBe(ORDER_OFFER_STATUS.EXPIRED);
    expect(await readOrderStatus(db, orderId)).toBe(ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT);
    expect(
      await db.select().from(orderOffers).where(eq(orderOffers.orderId, orderId)),
    ).toHaveLength(1);

    const path = COURIER_OFFERS_ROUTES.ACCEPT.replace(OFFER_ID_ROUTE_PARAM, String(offer.offerId));
    await postApi(app, `${COURIER_OFFERS_ROUTES.BASE}/${path}`)
      .set(COOKIE_HEADER, courier.cookies)
      .expect(HttpStatus.CONFLICT);
  });

  it('should not open an offer when OSRM finishes after the 10-minute auto-search deadline (2C)', async () => {
    const almostTen = new Date(Date.now() - (AUTO_SEARCH_TIMEOUT_MS - 2000));
    await markPaidConfirmedOrder(db, orderId, almostTen);

    getRoute.mockImplementationOnce(async () => {
      await db
        .update(orders)
        .set({ paidAt: new Date(Date.now() - AUTO_SEARCH_TIMEOUT_MS - 1000) })
        .where(eq(orders.orderId, orderId));

      return ROUTE;
    });

    await app.get(OrderDispatchService).dispatch(orderId);
    expect(
      await db.select().from(orderOffers).where(eq(orderOffers.orderId, orderId)),
    ).toHaveLength(0);

    await app.get(AssignmentRoundService).run();
    expect(
      await db.select().from(orderOffers).where(eq(orderOffers.orderId, orderId)),
    ).toHaveLength(0);
    expect(await readOrderStatus(db, orderId)).toBe(ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT);
  });
});
