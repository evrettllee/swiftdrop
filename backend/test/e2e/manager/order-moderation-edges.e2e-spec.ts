import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  MODERATION_DEADLINE_MS,
  MODERATION_EXPIRATION_REASON,
} from '@/common/constants/orders.constants';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { ORDERS_ROUTES } from '@/modules/orders/constants/orders.constants';
import { PAYMENT_CURRENCY, PAYMENT_EVENT } from '@/modules/payments/constants/payments.constants';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { createTestApp } from '@test/support/app';
import { COOKIE_HEADER, registerUser } from '@test/support/auth';
import { markPaidUnconfirmedOrder } from '@test/support/expiration';
import { getApi } from '@test/support/http';
import { postConfirm, postReject } from '@test/support/manager-assignment';
import { cancelOrder, type Cookies, placeOrders, readOrderStatus } from '@test/support/orders';
import {
  CHECKOUT_SESSION,
  createGatewayMock,
  insertPayment,
  postWebhook,
  readPaymentStatus,
  resetGatewayMock,
  VALID_ORDER_AMOUNT_MINOR,
  WEBHOOK_SIGNATURE,
} from '@test/support/payments';
import { resetServiceArea } from '@test/support/pricing';
import { createRoleSession } from '@test/support/profile';

describe('Manager order moderation edge cases (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let clientCookies: Cookies;
  let managerCookies: string;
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
    ({ cookies: clientCookies } = await registerUser(app));
    ({ cookies: managerCookies } = await createRoleSession(app, db, ROLE.MANAGER, '1'));
  });

  afterAll(async () => app.close());

  it('should block expired moderation, allow client cancellation, and cancel delayed stale webhook', async () => {
    const [expiredId, clientCancelId, lateWebhookId] = await placeOrders(app, clientCookies, 3);
    await markPaidUnconfirmedOrder(db, expiredId, new Date(Date.now() - MODERATION_DEADLINE_MS));
    await postConfirm(app, managerCookies, expiredId).expect(HttpStatus.CONFLICT);
    await postReject(app, managerCookies, expiredId, { reason: 'поздно' }).expect(
      HttpStatus.CONFLICT,
    );

    const pCancel = await markPaidUnconfirmedOrder(db, clientCancelId, new Date());
    await cancelOrder(app, clientCookies, clientCancelId).expect(HttpStatus.OK);
    expect(await readPaymentStatus(db, pCancel)).toBe(PAYMENT_STATUS.REFUNDED);

    const pLate = await insertPayment(db, lateWebhookId, {
      checkoutSessionId: CHECKOUT_SESSION.sessionId,
    });
    gateway.parseWebhook.mockReturnValueOnce({
      type: PAYMENT_EVENT.PAID,
      orderId: lateWebhookId,
      sessionId: CHECKOUT_SESSION.sessionId,
      paymentRef: 'pi_late',
      amountMinor: VALID_ORDER_AMOUNT_MINOR,
      currency: PAYMENT_CURRENCY,
      paidAt: new Date(Date.now() - MODERATION_DEADLINE_MS),
    });
    await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);
    expect(await readOrderStatus(db, lateWebhookId)).toBe(ORDER_STATUS.CANCELLED);
    expect(await readPaymentStatus(db, pLate)).toBe(PAYMENT_STATUS.REFUNDED);
    const lateDetails = await getApi(app, `${ORDERS_ROUTES.BASE}/${lateWebhookId}`)
      .set(COOKIE_HEADER, clientCookies)
      .expect(HttpStatus.OK);
    expect(lateDetails.body.cancelReason).toBe(MODERATION_EXPIRATION_REASON);
  });
});
