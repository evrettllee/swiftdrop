import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_REFUND_STATUS } from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { payments } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { PAYMENT_CURRENCY, PAYMENT_EVENT } from '@/modules/payments/constants/payments.constants';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import { placeOrders, readOrderStatus, setOrderStatus } from '@test/support/orders';
import {
  buildGatewayRefund,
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

describe('Refund webhook ordering, external active refund and late payments (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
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
    const registered = await registerUser(app);
    [orderId] = await placeOrders(app, registered.cookies, 1);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should ignore delayed non-terminal webhook and query authoritative state on same-second conflict', async () => {
    await setOrderStatus(db, orderId, ORDER_STATUS.CANCELLED);
    const paymentId = await insertPayment(db, orderId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: PAYMENT_REF,
    });
    const sameSecond = new Date('2026-12-10T10:00:00Z');

    gateway.parseWebhook
      .mockReturnValueOnce({
        type: PAYMENT_EVENT.REFUND,
        eventType: 'refund.updated',
        eventCreatedAt: sameSecond,
        refund: buildGatewayRefund({ refundId: 're_tie', status: PAYMENT_REFUND_STATUS.PENDING }),
      })
      .mockReturnValueOnce({
        type: PAYMENT_EVENT.REFUND,
        eventType: 'refund.updated',
        eventCreatedAt: sameSecond,
        refund: buildGatewayRefund({
          refundId: 're_tie',
          status: PAYMENT_REFUND_STATUS.REQUIRES_ACTION,
        }),
      })
      .mockReturnValueOnce({
        type: PAYMENT_EVENT.REFUND,
        eventType: 'refund.created',
        eventCreatedAt: new Date('2026-12-10T09:59:55Z'),
        refund: buildGatewayRefund({ refundId: 're_tie', status: PAYMENT_REFUND_STATUS.PENDING }),
      });

    await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);
    gateway.getRefund.mockResolvedValueOnce(
      buildGatewayRefund({ refundId: 're_tie', status: PAYMENT_REFUND_STATUS.SUCCEEDED }),
    );
    await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);
    await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);

    expect(gateway.getRefund).toHaveBeenCalledTimes(1);
    expect(await readPaymentStatus(db, paymentId)).toBe(PAYMENT_STATUS.REFUNDED);
  });

  it('should cancel active cancellable order when external webhook confirms full refund of its sole payment', async () => {
    await setOrderStatus(db, orderId, ORDER_STATUS.CONFIRMED);
    const paymentId = await insertPayment(db, orderId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: PAYMENT_REF,
    });
    gateway.parseWebhook.mockReturnValueOnce({
      type: PAYMENT_EVENT.REFUND,
      eventType: 'refund.created',
      eventCreatedAt: new Date(),
      refund: buildGatewayRefund({ refundId: 're_ext_1', status: PAYMENT_REFUND_STATUS.SUCCEEDED }),
    });

    await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);
    expect(await readPaymentStatus(db, paymentId)).toBe(PAYMENT_STATUS.REFUNDED);
    expect(await readOrderStatus(db, orderId)).toBe(ORDER_STATUS.CANCELLED);

    const [row] = await db.select().from(payments).where(eq(payments.paymentId, paymentId));
    expect(row.stripeRefundId).toBe('re_ext_1');
  });

  it('should refund late paid webhook on already cancelled order with valid amount', async () => {
    await setOrderStatus(db, orderId, ORDER_STATUS.CANCELLED);
    const paymentId = await insertPayment(db, orderId, { checkoutSessionId: 'cs_late_1' });
    gateway.parseWebhook.mockReturnValueOnce({
      type: PAYMENT_EVENT.PAID,
      orderId,
      sessionId: 'cs_late_1',
      paymentRef: PAYMENT_REF,
      amountMinor: VALID_ORDER_AMOUNT_MINOR,
      currency: PAYMENT_CURRENCY,
    });

    await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);
    expect(await readPaymentStatus(db, paymentId)).toBe(PAYMENT_STATUS.REFUNDED);
  });
});
