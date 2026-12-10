import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import {
  CHECKOUT_SESSION_STATUS,
  PAYMENT_CURRENCY,
  PAYMENT_EVENT,
  SESSION_EXPIRE_RESULT,
} from '@/modules/payments/constants/payments.constants';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { PaymentReconciliationService } from '@/modules/payments/services/payment-reconciliation.service';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import { cancelOrder, type Cookies, placeOrders, readOrderStatus } from '@test/support/orders';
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

describe('Payment mismatch verification (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let cookies: Cookies;
  let orderId: number;
  let paymentId: number;
  const getRoute = jest.fn();
  const gateway = createGatewayMock();

  const paidEvent = () => ({
    type: PAYMENT_EVENT.PAID,
    orderId,
    sessionId: CHECKOUT_SESSION.sessionId,
    paymentRef: PAYMENT_REF,
    amountMinor: VALID_ORDER_AMOUNT_MINOR,
    currency: PAYMENT_CURRENCY,
  });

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
  });

  afterAll(async () => {
    await app.close();
  });

  it('should ignore paid webhook events with mismatched amount, currency, or orderId', async () => {
    const mismatches = [
      { ...paidEvent(), amountMinor: VALID_ORDER_AMOUNT_MINOR - 100 },
      { ...paidEvent(), currency: 'eur' },
      { ...paidEvent(), orderId: orderId + 999 },
    ];

    for (const mismatch of mismatches) {
      gateway.parseWebhook.mockReturnValueOnce(mismatch);
      await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);
    }

    expect(await readPaymentStatus(db, paymentId)).toBe(PAYMENT_STATUS.PENDING);
    expect(await readOrderStatus(db, orderId)).toBe(ORDER_STATUS.PENDING);
    expect(gateway.refund).not.toHaveBeenCalled();
  });

  it('should leave payment pending without refund when retrieved session amount mismatches payment', async () => {
    gateway.expireCheckoutSession.mockResolvedValue(SESSION_EXPIRE_RESULT.NOT_OPEN);
    gateway.getCheckoutSession.mockResolvedValue({
      status: CHECKOUT_SESSION_STATUS.COMPLETE,
      isPaid: true,
      paymentRef: PAYMENT_REF,
      orderId,
      amountMinor: VALID_ORDER_AMOUNT_MINOR - 100,
      currency: PAYMENT_CURRENCY,
    });

    const response = await cancelOrder(app, cookies, orderId).expect(HttpStatus.OK);
    const reconciled = await app.get(PaymentReconciliationService).reconcileCancelledOrders();

    expect(response.body).toEqual({ orderId, status: ORDER_STATUS.CANCELLED });
    expect(reconciled).toMatchObject({
      orderCount: 1,
      failedOrderCount: 0,
      outcomes: { failed: 0, refunded: 0, left_pending: 1 },
    });
    expect(gateway.refund).not.toHaveBeenCalled();
    expect(await readPaymentStatus(db, paymentId)).toBe(PAYMENT_STATUS.PENDING);
  });
});
