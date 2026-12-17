import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_REFUND_STATUS } from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orders, payments } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { PAYMENT_CURRENCY, PAYMENT_EVENT } from '@/modules/payments/constants/payments.constants';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { PaymentReconciliationService } from '@/modules/payments/services/payment-reconciliation.service';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import { APP_HOOK_TIMEOUT_MS } from '@test/support/constants';
import { placeOrders, setOrderStatus } from '@test/support/orders';
import {
  buildGatewayRefund,
  createGatewayMock,
  insertPayment,
  postWebhook,
  readPaymentStatus,
  resetGatewayMock,
  VALID_ORDER_AMOUNT_MINOR,
  WEBHOOK_SIGNATURE,
} from '@test/support/payments';
import { resetServiceArea } from '@test/support/pricing';

describe('Settled payment priority and composite FK (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let reconciliation: PaymentReconciliationService;
  let orderId: number;
  let otherOrderId: number;
  const getRoute = jest.fn();
  const gateway = createGatewayMock();

  beforeAll(async () => {
    app = await createTestApp([
      { token: OsrmService, useValue: { getRoute } },
      { token: PaymentGateway, useValue: gateway },
    ]);
    db = app.get<Database>(DRIZZLE);
    reconciliation = app.get(PaymentReconciliationService);
  }, APP_HOOK_TIMEOUT_MS);

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    resetGatewayMock(gateway);
    const { cookies } = await registerUser(app);
    [orderId, otherOrderId] = await placeOrders(app, cookies, 2);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('should settle atomically under concurrent paid webhooks with identical paidAt', async () => {
    await insertPayment(db, orderId, { status: PAYMENT_STATUS.FAILED });
    await insertPayment(db, orderId);
    const rows = await db
      .select({ paymentId: payments.paymentId, sessionId: payments.checkoutSessionId })
      .from(payments)
      .where(eq(payments.orderId, orderId))
      .orderBy(payments.paymentId);
    const paidAt = new Date();
    const refs = new Map([
      [rows[0].paymentId, 'pi_same_a'],
      [rows[1].paymentId, 'pi_same_b'],
    ]);
    for (const [idx, ref] of ['pi_same_b', 'pi_same_a'].entries()) {
      gateway.parseWebhook.mockReturnValueOnce({
        type: PAYMENT_EVENT.PAID,
        orderId,
        sessionId: rows[idx === 0 ? 1 : 0].sessionId,
        paymentRef: ref,
        amountMinor: VALID_ORDER_AMOUNT_MINOR,
        currency: PAYMENT_CURRENCY,
        paidAt,
      });
    }

    await Promise.all([
      postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK),
      postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK),
    ]);

    const [order] = await db
      .select({ settledPaymentId: orders.settledPaymentId })
      .from(orders)
      .where(eq(orders.orderId, orderId));
    const settledId = order.settledPaymentId;
    const loser = rows.find((row) => row.paymentId !== settledId);

    if (settledId === null || loser === undefined) {
      throw new Error('Expected settled payment and loser');
    }
    expect(await readPaymentStatus(db, settledId)).toBe(PAYMENT_STATUS.PAID);
    expect(await readPaymentStatus(db, loser.paymentId)).toBe(PAYMENT_STATUS.REFUNDED);
    expect(gateway.refund).toHaveBeenCalledTimes(1);
    expect(gateway.refund).toHaveBeenCalledWith(refs.get(loser.paymentId));
  });

  it('should refund earlier duplicate when settledPaymentId > earlierId and enforce composite FK', async () => {
    await setOrderStatus(db, orderId, ORDER_STATUS.CONFIRMED);
    const p1 = await insertPayment(db, orderId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_old',
    });
    const p2 = await insertPayment(db, orderId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_new',
    });
    const otherPay = await insertPayment(db, otherOrderId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_other',
    });
    await db.update(orders).set({ settledPaymentId: p2 }).where(eq(orders.orderId, orderId));

    await expect(
      db.update(orders).set({ settledPaymentId: otherPay }).where(eq(orders.orderId, orderId)),
    ).rejects.toThrow();

    const t0 = new Date('2026-12-10T12:00:00Z');
    gateway.refund.mockResolvedValueOnce(
      buildGatewayRefund({
        refundId: 're_old',
        paymentRef: 'pi_old',
        status: PAYMENT_REFUND_STATUS.SUCCEEDED,
        createdAt: t0,
      }),
    );
    await expect(reconciliation.reconcileScheduled(t0)).resolves.toMatchObject({
      confirmedCount: 1,
    });
    expect(gateway.refund).toHaveBeenCalledWith('pi_old');
    expect(await readPaymentStatus(db, p1)).toBe(PAYMENT_STATUS.REFUNDED);
    expect(await readPaymentStatus(db, p2)).toBe(PAYMENT_STATUS.PAID);
  });
});
