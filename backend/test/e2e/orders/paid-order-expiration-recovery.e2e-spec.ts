import { HttpStatus, ServiceUnavailableException } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import {
  MANUAL_ASSIGNMENT_DEADLINE_MS,
  PAID_ORDER_EXPIRATION_REASON,
} from '@/common/constants/orders.constants';
import { MS_PER_MINUTE } from '@/common/constants/time.constants';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ORDER_OFFER_STATUS } from '@/common/enums/order-offer-status.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orderOffers } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { ORDERS_ROUTES } from '@/modules/orders/constants/orders.constants';
import { PaidOrderExpirationService } from '@/modules/orders/services/paid-order-expiration.service';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { PaymentReconciliationService } from '@/modules/payments/services/payment-reconciliation.service';
import { createTestApp } from '@test/support/app';
import { addCourierSession, insertOffer } from '@test/support/assignment';
import { COOKIE_HEADER, registerUser } from '@test/support/auth';
import { CAR, COURIER_ACCOUNT } from '@test/support/couriers';
import { markPaidConfirmedOrder } from '@test/support/expiration';
import { MINSK_PICKUP } from '@test/support/fixtures';
import { getApi } from '@test/support/http';
import { getManagerOrder } from '@test/support/manager';
import { postAssign } from '@test/support/manager-assignment';
import { listDbUserNotifications } from '@test/support/notifications';
import { type Cookies, placeOrders, readOrderStatus, setOrderStatus } from '@test/support/orders';
import { createGatewayMock, readPaymentStatus, resetGatewayMock } from '@test/support/payments';
import { resetServiceArea } from '@test/support/pricing';
import { createRoleSession } from '@test/support/profile';

describe('Paid order expiration refund recovery and notifications (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let expiration: PaidOrderExpirationService;
  let clientCookies: Cookies;
  let clientUserId: number;
  let managerCookies: string;
  let managerUserId: number;
  let courier: { courierProfileId: number; cookies: string };
  let orderId: number;
  const getRoute = jest.fn();
  const gateway = createGatewayMock();

  beforeAll(async () => {
    app = await createTestApp([
      { token: OsrmService, useValue: { getRoute } },
      { token: PaymentGateway, useValue: gateway },
    ]);
    db = app.get<Database>(DRIZZLE);
    expiration = app.get(PaidOrderExpirationService);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    resetGatewayMock(gateway);
    const registered = await registerUser(app);
    clientCookies = registered.cookies;
    clientUserId = registered.body.user.userId;
    ({ cookies: managerCookies, userId: managerUserId } = await createRoleSession(
      app,
      db,
      ROLE.MANAGER,
      '1',
    ));
    courier = await addCourierSession(app, db, COURIER_ACCOUNT, CAR, MINSK_PICKUP);
    [orderId] = await placeOrders(app, clientCookies, 1);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should commit cancellation on Stripe failure, block assign, recover via reconciliation and notify once', async () => {
    const overduePaidAt = new Date(Date.now() - MANUAL_ASSIGNMENT_DEADLINE_MS - MS_PER_MINUTE);
    const paymentId = await markPaidConfirmedOrder(db, orderId, overduePaidAt);
    await setOrderStatus(db, orderId, ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT);
    const offerId = await insertOffer(db, orderId, courier.courierProfileId);
    gateway.refund.mockRejectedValueOnce(new ServiceUnavailableException('stripe outage'));

    await expect(expiration.expireEligible()).resolves.toBe(1);
    expect(await readOrderStatus(db, orderId)).toBe(ORDER_STATUS.CANCELLED);
    expect(await readPaymentStatus(db, paymentId)).toBe(PAYMENT_STATUS.PAID);
    expect(
      (
        await db
          .select({ status: orderOffers.status })
          .from(orderOffers)
          .where(eq(orderOffers.offerId, offerId))
      )[0].status,
    ).toBe(ORDER_OFFER_STATUS.REVOKED);

    await postAssign(app, managerCookies, orderId, courier.courierProfileId).expect(
      HttpStatus.CONFLICT,
    );
    await expect(expiration.expireEligible()).resolves.toBe(0);
    expect((await listDbUserNotifications(db, clientUserId)).map((n) => n.eventType)).not.toContain(
      NOTIFICATION_EVENT_TYPE.PAYMENT_REFUNDED,
    );

    const summary = await app.get(PaymentReconciliationService).reconcileCancelledOrders();
    expect(summary).toMatchObject({
      orderCount: 1,
      failedOrderCount: 0,
      outcomes: { refunded: 1 },
    });
    expect(await readPaymentStatus(db, paymentId)).toBe(PAYMENT_STATUS.REFUNDED);

    const clientNotes = await listDbUserNotifications(db, clientUserId);
    const managerOps = (await listDbUserNotifications(db, managerUserId)).filter(
      (n) => n.category === NOTIFICATION_CATEGORY.OPERATIONS,
    );
    expect(
      clientNotes.filter((n) => n.eventType === NOTIFICATION_EVENT_TYPE.ORDER_CANCELLED),
    ).toHaveLength(1);
    expect(
      clientNotes.filter((n) => n.eventType === NOTIFICATION_EVENT_TYPE.PAYMENT_REFUNDED),
    ).toHaveLength(1);
    expect(clientNotes.every((n) => n.body.includes('№') && !/#\d+/.test(n.body))).toBe(true);
    expect(managerOps.map((n) => n.eventType)).toContain(NOTIFICATION_EVENT_TYPE.ORDER_CANCELLED);

    const clientDetails = await getApi(app, `${ORDERS_ROUTES.BASE}/${orderId}`)
      .set(COOKIE_HEADER, clientCookies)
      .expect(HttpStatus.OK);
    expect(clientDetails.body).toMatchObject({
      status: ORDER_STATUS.CANCELLED,
      cancelledBy: 'system',
      cancelReason: PAID_ORDER_EXPIRATION_REASON,
      payment: { status: PAYMENT_STATUS.REFUNDED },
    });
    const managerDetails = await getManagerOrder(app, managerCookies, orderId).expect(
      HttpStatus.OK,
    );
    expect(managerDetails.body.actions).toEqual({
      canConfirm: false,
      canReject: false,
      canAssign: false,
      canReassign: false,
      canRestartAutoAssign: false,
      canCancel: false,
    });
  });
});
