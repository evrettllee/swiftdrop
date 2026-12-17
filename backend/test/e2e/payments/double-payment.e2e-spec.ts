import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orders, payments } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { ORDERS_ROUTES } from '@/modules/orders/constants/orders.constants';
import { PAYMENT_CURRENCY, PAYMENT_EVENT } from '@/modules/payments/constants/payments.constants';
import { createTestApp } from '@test/support/app';
import { COOKIE_HEADER, registerUser } from '@test/support/auth';
import { getApi } from '@test/support/http';
import { placeOrders, readOrderStatus } from '@test/support/orders';
import {
  createGatewayMock,
  insertPayment,
  postWebhook,
  readPaymentStatus,
  resetGatewayMock,
  VALID_ORDER_AMOUNT_MINOR,
  WEBHOOK_SIGNATURE,
} from '@test/support/payments';
import { resetServiceArea } from '@test/support/pricing';

const EARLIER_PAYMENT_REF = 'pi_test_earlier';
const LATER_PAYMENT_REF = 'pi_test_later';

describe('Two paid payments of one order (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let clientCookies: string;
  let orderId: number;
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

    const { cookies } = await registerUser(app);
    clientCookies = cookies;
    [orderId] = await placeOrders(app, cookies, 1);
  });

  afterAll(async () => {
    await app.close();
  });

  // Two attempts of the order, both paid in Stripe: the earlier one was closed (failed) but its
  // page was still open. The events come in the given order of the attempts.
  async function payBothAttempts(
    eventOrder: 'earlier-first' | 'later-first',
  ): Promise<{ earlierId: number; laterId: number }> {
    const earlierId = await insertPayment(db, orderId, { status: PAYMENT_STATUS.FAILED });
    const laterId = await insertPayment(db, orderId);
    const [earlier, later] = await db
      .select({ sessionId: payments.checkoutSessionId })
      .from(payments)
      .where(eq(payments.orderId, orderId))
      .orderBy(payments.paymentId);
    const events = [
      { sessionId: earlier.sessionId, paymentRef: EARLIER_PAYMENT_REF },
      { sessionId: later.sessionId, paymentRef: LATER_PAYMENT_REF },
    ];

    if (eventOrder === 'later-first') {
      events.reverse();
    }

    for (const event of events) {
      gateway.parseWebhook.mockReturnValueOnce({
        type: PAYMENT_EVENT.PAID,
        orderId,
        amountMinor: VALID_ORDER_AMOUNT_MINOR,
        currency: PAYMENT_CURRENCY,
        ...event,
      });
      await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);
    }

    return { earlierId, laterId };
  }

  const CASES = [
    {
      eventOrder: 'earlier-first' as const,
      kept: 'earlier' as const,
      refundedRef: LATER_PAYMENT_REF,
    },
    {
      eventOrder: 'later-first' as const,
      kept: 'later' as const,
      refundedRef: EARLIER_PAYMENT_REF,
    },
  ];

  it.each(CASES)(
    'should keep settled payment and refund duplicate when both are paid ($eventOrder)',
    async ({ eventOrder, kept, refundedRef }) => {
      const { earlierId, laterId } = await payBothAttempts(eventOrder);
      const expectedSettled = kept === 'earlier' ? earlierId : laterId;
      const expectedRefunded = kept === 'earlier' ? laterId : earlierId;
      const [order] = await db
        .select({ settledPaymentId: orders.settledPaymentId })
        .from(orders)
        .where(eq(orders.orderId, orderId));

      expect(await readOrderStatus(db, orderId)).toBe(ORDER_STATUS.AWAITING_CONFIRMATION);
      expect(order.settledPaymentId).toBe(expectedSettled);
      expect(await readPaymentStatus(db, expectedSettled)).toBe(PAYMENT_STATUS.PAID);
      expect(await readPaymentStatus(db, expectedRefunded)).toBe(PAYMENT_STATUS.REFUNDED);
      expect(gateway.refund).toHaveBeenCalledTimes(1);
      expect(gateway.refund).toHaveBeenCalledWith(refundedRef);
      const details = await getApi(app, `${ORDERS_ROUTES.BASE}/${orderId}`)
        .set(COOKIE_HEADER, clientCookies)
        .expect(HttpStatus.OK);
      expect(details.body.payment?.status).toBe(PAYMENT_STATUS.PAID);
    },
  );

  it('should not refund again when the event of the second payment comes again', async () => {
    const { laterId } = await payBothAttempts('earlier-first');
    const [later] = await db
      .select({ sessionId: payments.checkoutSessionId })
      .from(payments)
      .where(eq(payments.paymentId, laterId));
    gateway.parseWebhook.mockReturnValueOnce({
      type: PAYMENT_EVENT.PAID,
      orderId,
      sessionId: later.sessionId,
      paymentRef: LATER_PAYMENT_REF,
      amountMinor: VALID_ORDER_AMOUNT_MINOR,
      currency: PAYMENT_CURRENCY,
    });

    await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);

    expect(gateway.refund).toHaveBeenCalledTimes(1);
    expect(await readPaymentStatus(db, laterId)).toBe(PAYMENT_STATUS.REFUNDED);
  });
});
