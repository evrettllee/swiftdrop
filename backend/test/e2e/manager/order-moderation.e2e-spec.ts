import { HttpStatus, ServiceUnavailableException } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orderOffers } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { ORDERS_ROUTES } from '@/modules/orders/constants/orders.constants';
import { PAYMENT_CURRENCY, PAYMENT_EVENT } from '@/modules/payments/constants/payments.constants';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { PaymentReconciliationService } from '@/modules/payments/services/payment-reconciliation.service';
import { createTestApp } from '@test/support/app';
import { addCourierSession } from '@test/support/assignment';
import { COOKIE_HEADER, registerUser } from '@test/support/auth';
import { CAR, COURIER_ACCOUNT } from '@test/support/couriers';
import { markPaidUnconfirmedOrder } from '@test/support/expiration';
import { MINSK_PICKUP, ROUTE } from '@test/support/fixtures';
import { getApi } from '@test/support/http';
import { getManagerOrder } from '@test/support/manager';
import { postConfirm, postManagerCancel, postReject } from '@test/support/manager-assignment';
import { listDbUserNotifications } from '@test/support/notifications';
import { type Cookies, placeOrders, readOrderStatus } from '@test/support/orders';
import {
  CHECKOUT_SESSION,
  createGatewayMock,
  insertPayment,
  PAYMENT_REF,
  postWebhook,
  readPaymentStatus,
  resetGatewayMock,
  VALID_ORDER_AMOUNT_MINOR,
  WEBHOOK_SIGNATURE,
} from '@test/support/payments';
import { resetServiceArea } from '@test/support/pricing';
import { createRoleSession } from '@test/support/profile';

describe('Manager order moderation (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let clientCookies: Cookies;
  let clientUserId: number;
  let managerCookies: string;
  let managerUserId: number;
  let courierCookies: string;
  const getRoute = jest.fn();
  const gateway = createGatewayMock();

  beforeAll(async () => {
    app = await createTestApp([
      { token: OsrmService, useValue: { getRoute } },
      { token: PaymentGateway, useValue: gateway },
    ]);
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    resetGatewayMock(gateway);
    getRoute.mockResolvedValue({ ...ROUTE, points: [MINSK_PICKUP, MINSK_PICKUP] });
    const reg = await registerUser(app);
    clientCookies = reg.cookies;
    clientUserId = reg.body.user.userId;
    ({ cookies: managerCookies, userId: managerUserId } = await createRoleSession(
      app,
      db,
      ROLE.MANAGER,
      '1',
    ));
    ({ cookies: courierCookies } = await addCourierSession(
      app,
      db,
      COURIER_ACCOUNT,
      CAR,
      MINSK_PICKUP,
    ));
  });

  afterAll(async () => app.close());

  it('should confirm paid order, start dispatch and expose moderation details', async () => {
    const [orderId] = await placeOrders(app, clientCookies, 1);
    await insertPayment(db, orderId, { checkoutSessionId: CHECKOUT_SESSION.sessionId });
    gateway.parseWebhook.mockReturnValueOnce({
      type: PAYMENT_EVENT.PAID,
      orderId,
      sessionId: CHECKOUT_SESSION.sessionId,
      paymentRef: PAYMENT_REF,
      amountMinor: VALID_ORDER_AMOUNT_MINOR,
      currency: PAYMENT_CURRENCY,
    });
    await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);

    const before = await getManagerOrder(app, managerCookies, orderId).expect(HttpStatus.OK);
    expect(before.body.actions).toMatchObject({
      canConfirm: true,
      canReject: true,
      canCancel: false,
    });
    expect((await listDbUserNotifications(db, managerUserId)).map((n) => n.eventType)).toContain(
      NOTIFICATION_EVENT_TYPE.ORDER_AWAITING_CONFIRMATION,
    );

    await postConfirm(app, clientCookies, orderId).expect(HttpStatus.FORBIDDEN);
    await postConfirm(app, courierCookies, orderId).expect(HttpStatus.FORBIDDEN);
    await postManagerCancel(app, managerCookies, orderId, { reason: 'x' }).expect(
      HttpStatus.CONFLICT,
    );
    const confirmed = await postConfirm(app, managerCookies, orderId).expect(HttpStatus.OK);
    expect(confirmed.body).toEqual({ orderId, status: ORDER_STATUS.CONFIRMED });
    expect(
      await db.select().from(orderOffers).where(eq(orderOffers.orderId, orderId)),
    ).toHaveLength(1);
    expect((await listDbUserNotifications(db, clientUserId)).map((n) => n.eventType)).toContain(
      NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
    );
  });

  it('should reject with reason, preserve rejection on transient Stripe error, and recover refund', async () => {
    const [orderId] = await placeOrders(app, clientCookies, 1);
    const paymentId = await markPaidUnconfirmedOrder(db, orderId, new Date());
    await postReject(app, managerCookies, orderId, { reason: '   ' }).expect(
      HttpStatus.BAD_REQUEST,
    );
    gateway.refund.mockRejectedValueOnce(new ServiceUnavailableException('stripe down'));

    const res = await postReject(app, managerCookies, orderId, {
      reason: '  Нет курьеров  ',
    }).expect(HttpStatus.OK);
    expect(res.body).toEqual({ orderId, status: ORDER_STATUS.REJECTED, refund: 'pending' });
    expect(await readOrderStatus(db, orderId)).toBe(ORDER_STATUS.REJECTED);
    const details = await getApi(app, `${ORDERS_ROUTES.BASE}/${orderId}`)
      .set(COOKIE_HEADER, clientCookies)
      .expect(HttpStatus.OK);
    expect(details.body).toMatchObject({ rejectionReason: 'Нет курьеров', cancelReason: null });

    await app.get(PaymentReconciliationService).reconcileCancelledOrders();
    expect(await readPaymentStatus(db, paymentId)).toBe(PAYMENT_STATUS.REFUNDED);
  });
});
