import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { MANUAL_ASSIGNMENT_DEADLINE_MS } from '@/common/constants/orders.constants';
import { MS_PER_MINUTE } from '@/common/constants/time.constants';
import { ORDER_OFFER_STATUS } from '@/common/enums/order-offer-status.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orderOffers, orderStatusHistory } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { PaidOrderExpirationService } from '@/modules/orders/services/paid-order-expiration.service';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { SOCKET_EVENTS } from '@/modules/realtime/constants/socket-events.constants';
import { createTestApp } from '@test/support/app';
import { addCourierSession, insertOffer } from '@test/support/assignment';
import { registerUser } from '@test/support/auth';
import { OpenSockets } from '@test/support/chat';
import { CAR, COURIER_ACCOUNT } from '@test/support/couriers';
import { markPaidConfirmedOrder } from '@test/support/expiration';
import { MINSK_PICKUP } from '@test/support/fixtures';
import { postAssign } from '@test/support/manager-assignment';
import {
  cancelOrder,
  type Cookies,
  placeOrders,
  readOrderStatus,
  setOrderStatus,
} from '@test/support/orders';
import { createGatewayMock, readPaymentStatus, resetGatewayMock } from '@test/support/payments';
import { resetServiceArea } from '@test/support/pricing';
import { createRoleSession } from '@test/support/profile';
import { listenTestApp, waitForEvent } from '@test/support/sockets';
import { settle, watchOrderStatus } from '@test/support/tracking';

describe('Paid unassigned order expiration concurrency and realtime (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let baseUrl: string;
  let expiration: PaidOrderExpirationService;
  let clientCookies: Cookies;
  let managerCookies: string;
  let courier: { courierProfileId: number; cookies: string };
  let orderId: number;
  const sockets = new OpenSockets();
  const getRoute = jest.fn();
  const gateway = createGatewayMock();

  beforeAll(async () => {
    app = await createTestApp([
      { token: OsrmService, useValue: { getRoute } },
      { token: PaymentGateway, useValue: gateway },
    ]);
    db = app.get<Database>(DRIZZLE);
    baseUrl = await listenTestApp(app);
    expiration = app.get(PaidOrderExpirationService);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    resetGatewayMock(gateway);
    ({ cookies: clientCookies } = await registerUser(app));
    ({ cookies: managerCookies } = await createRoleSession(app, db, ROLE.MANAGER, '1'));
    courier = await addCourierSession(app, db, COURIER_ACCOUNT, CAR, MINSK_PICKUP);
    [orderId] = await placeOrders(app, clientCookies, 1);
  });

  afterEach(() => {
    sockets.closeAll();
  });

  afterAll(async () => {
    await app.close();
  });

  it('should keep concurrent assignment and expiration mutually exclusive', async () => {
    const almostExpired = new Date(Date.now() - MANUAL_ASSIGNMENT_DEADLINE_MS + MS_PER_MINUTE);
    await markPaidConfirmedOrder(db, orderId, almostExpired);
    await setOrderStatus(db, orderId, ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT);

    const expireAt = new Date(almostExpired.getTime() + MANUAL_ASSIGNMENT_DEADLINE_MS);
    const [expiredCount, assignRes] = await Promise.all([
      expiration.expireEligible(expireAt),
      postAssign(app, managerCookies, orderId, courier.courierProfileId),
    ]);
    const finalStatus = await readOrderStatus(db, orderId);

    if (assignRes.status === HttpStatus.OK) {
      expect(expiredCount).toBe(0);
      expect(finalStatus).toBe(ORDER_STATUS.COURIER_ASSIGNED);
    } else {
      expect(assignRes.status).toBe(HttpStatus.CONFLICT);
      expect(expiredCount).toBe(1);
      expect(finalStatus).toBe(ORDER_STATUS.CANCELLED);
    }
  });

  it('should cancel and refund once under concurrent client cancel and expiration', async () => {
    const paymentId = await markPaidConfirmedOrder(
      db,
      orderId,
      new Date(Date.now() - MANUAL_ASSIGNMENT_DEADLINE_MS),
    );
    await setOrderStatus(db, orderId, ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT);

    const [expiredCount, cancelRes] = await Promise.all([
      expiration.expireEligible(),
      cancelOrder(app, clientCookies, orderId),
    ]);
    const cancellations = await db
      .select()
      .from(orderStatusHistory)
      .where(eq(orderStatusHistory.orderId, orderId));

    expect(await readOrderStatus(db, orderId)).toBe(ORDER_STATUS.CANCELLED);
    expect(await readPaymentStatus(db, paymentId)).toBe(PAYMENT_STATUS.REFUNDED);
    expect(gateway.refund).toHaveBeenCalledTimes(1);
    expect(cancellations.filter((row) => row.status === ORDER_STATUS.CANCELLED)).toHaveLength(1);
    expect(expiredCount === 1 || cancelRes.status === HttpStatus.OK).toBe(true);
  });

  it('should emit offer:closed, order:status and staff:order when an order with an offer expires', async () => {
    await markPaidConfirmedOrder(db, orderId, new Date(Date.now() - MANUAL_ASSIGNMENT_DEADLINE_MS));
    const offerId = await insertOffer(db, orderId, courier.courierProfileId);
    const clientWatcher = await watchOrderStatus(sockets, baseUrl, clientCookies, orderId);
    const managerSocket = await sockets.connect(baseUrl, managerCookies);
    const courierSocket = await sockets.connect(baseUrl, courier.cookies);

    const offerClosed = waitForEvent<{ offerId: number }>(
      courierSocket,
      SOCKET_EVENTS.OFFER_CLOSED,
    );
    const staffOrderEvent = waitForEvent<{ orderId: number; kind: string; status: string }>(
      managerSocket,
      SOCKET_EVENTS.STAFF_ORDER,
    );

    await expect(expiration.expireEligible()).resolves.toBe(1);
    await settle(clientWatcher);

    expect(await offerClosed).toEqual({ offerId });
    expect(clientWatcher.events).toEqual([
      { orderId, status: ORDER_STATUS.CANCELLED, estimatedDeliveryAt: expect.any(String) },
    ]);
    expect(await staffOrderEvent).toMatchObject({
      orderId,
      kind: 'status',
      status: ORDER_STATUS.CANCELLED,
    });
    const [offer] = await db
      .select({ status: orderOffers.status })
      .from(orderOffers)
      .where(eq(orderOffers.offerId, offerId));
    expect(offer.status).toBe(ORDER_OFFER_STATUS.REVOKED);
  });
});
