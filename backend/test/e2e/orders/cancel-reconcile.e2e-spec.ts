import { HttpStatus, Logger, ServiceUnavailableException } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { PaymentReconciliationService } from '@/modules/payments/services/payment-reconciliation.service';
import {
  CHECKOUT_SESSION_STATUS,
  PAYMENT_CURRENCY,
  PAYMENT_EVENT,
  SESSION_EXPIRE_RESULT,
} from '@/modules/payments/constants/payments.constants';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import {
  cancelOrder,
  type Cookies,
  placeOrders,
  readOrderStatus,
  setOrderStatus,
} from '@test/support/orders';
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

const PAYMENT_REF = 'pi_test_reconciled';

describe('Order cancellation with a session that is no longer open (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let cookies: Cookies;
  let orderId: number;
  let paymentId: number;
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

    ({ cookies } = await registerUser(app));
    [orderId] = await placeOrders(app, cookies, 1);
    paymentId = await insertPayment(db, orderId, { checkoutSessionId: CHECKOUT_SESSION.sessionId });
    // Stripe refuses to close the session: it is no longer open.
    gateway.expireCheckoutSession.mockResolvedValue(SESSION_EXPIRE_RESULT.NOT_OPEN);
  });

  afterAll(async () => {
    await app.close();
  });

  const expiredSession = () => ({
    orderId,
    amountMinor: VALID_ORDER_AMOUNT_MINOR,
    currency: PAYMENT_CURRENCY,
    status: CHECKOUT_SESSION_STATUS.EXPIRED,
    isPaid: false,
    paymentRef: null,
  });

  function paySession(): void {
    gateway.getCheckoutSession.mockResolvedValue({
      ...expiredSession(),
      status: CHECKOUT_SESSION_STATUS.COMPLETE,
      isPaid: true,
      paymentRef: PAYMENT_REF,
    });
  }

  it('should mark the payment failed without an error in the log when its session has expired', async () => {
    gateway.getCheckoutSession.mockResolvedValue(expiredSession());
    const error = jest.spyOn(Logger.prototype, 'error');

    const response = await cancelOrder(app, cookies, orderId);

    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
    expect(response.status).toBe(HttpStatus.OK);
    expect(gateway.getCheckoutSession).toHaveBeenCalledWith(CHECKOUT_SESSION.sessionId);
    expect(await readPaymentStatus(db, paymentId)).toBe(PAYMENT_STATUS.FAILED);
    expect(await readOrderStatus(db, orderId)).toBe(ORDER_STATUS.CANCELLED);
    expect(gateway.refund).not.toHaveBeenCalled();
  });

  it('should mark the payment paid and refund it at once when its session was paid', async () => {
    paySession();

    const response = await cancelOrder(app, cookies, orderId);

    expect(response.status).toBe(HttpStatus.OK);
    expect(gateway.refund).toHaveBeenCalledTimes(1);
    expect(gateway.refund).toHaveBeenCalledWith(PAYMENT_REF);
    expect(await readPaymentStatus(db, paymentId)).toBe(PAYMENT_STATUS.REFUNDED);
    expect(await readOrderStatus(db, orderId)).toBe(ORDER_STATUS.CANCELLED);
  });

  it('should change nothing when the webhook of the paid session comes after the reconciliation', async () => {
    paySession();
    await cancelOrder(app, cookies, orderId).expect(HttpStatus.OK);
    gateway.parseWebhook.mockReturnValue({
      type: PAYMENT_EVENT.PAID,
      orderId,
      sessionId: CHECKOUT_SESSION.sessionId,
      paymentRef: PAYMENT_REF,
      amountMinor: VALID_ORDER_AMOUNT_MINOR,
      currency: PAYMENT_CURRENCY,
    });

    await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);
    await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);

    expect(gateway.refund).toHaveBeenCalledTimes(1);
    expect(await readPaymentStatus(db, paymentId)).toBe(PAYMENT_STATUS.REFUNDED);
    expect(await readOrderStatus(db, orderId)).toBe(ORDER_STATUS.CANCELLED);
  });

  it('should recover a cancelled order payment left paid after a failed refund and stay idempotent', async () => {
    gateway.getCheckoutSession.mockResolvedValue(expiredSession());
    await setOrderStatus(db, orderId, ORDER_STATUS.CANCELLED);
    const paidId = await insertPayment(db, orderId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: PAYMENT_REF,
    });
    const reconciliation = app.get(PaymentReconciliationService);

    expect(await reconciliation.reconcileCancelledOrders()).toMatchObject({
      orderCount: 1,
      failedOrderCount: 0,
      outcomes: { failed: 1, refunded: 1, left_pending: 0 },
    });
    expect(await reconciliation.reconcileCancelledOrders()).toMatchObject({
      orderCount: 0,
      failedOrderCount: 0,
    });
    expect(await readPaymentStatus(db, paymentId)).toBe(PAYMENT_STATUS.FAILED);
    expect(await readPaymentStatus(db, paidId)).toBe(PAYMENT_STATUS.REFUNDED);
  });

  it('should roll back markPaid when cancelling a pending order fails during Stripe refund', async () => {
    paySession();
    gateway.refund.mockRejectedValueOnce(new ServiceUnavailableException());

    await cancelOrder(app, cookies, orderId).expect(HttpStatus.SERVICE_UNAVAILABLE);

    expect(await readOrderStatus(db, orderId)).toBe(ORDER_STATUS.PENDING);
    expect(await readPaymentStatus(db, paymentId)).toBe(PAYMENT_STATUS.PENDING);
  });
});
