import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_REFUND_STATUS } from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orders, payments } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { ORDERS_ROUTES } from '@/modules/orders/constants/orders.constants';
import { PAYMENT_CURRENCY, PAYMENT_EVENT } from '@/modules/payments/constants/payments.constants';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { PaymentReconciliationService } from '@/modules/payments/services/payment-reconciliation.service';
import { createTestApp } from '@test/support/app';
import { COOKIE_HEADER, registerUser } from '@test/support/auth';
import { APP_HOOK_TIMEOUT_MS } from '@test/support/constants';
import { getApi } from '@test/support/http';
import { getManagerOrder } from '@test/support/manager';
import { postConfirm } from '@test/support/manager-assignment';
import { type Cookies, placeOrders, setOrderStatus } from '@test/support/orders';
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
import { createRoleSession } from '@test/support/profile';

describe('Refunded authoritative primary with excess PAID duplicate (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let reconciliation: PaymentReconciliationService;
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
    reconciliation = app.get(PaymentReconciliationService);
  }, APP_HOOK_TIMEOUT_MS);

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    resetGatewayMock(gateway);
    ({ cookies: clientCookies } = await registerUser(app));
    ({ cookies: managerCookies } = await createRoleSession(app, db, ROLE.MANAGER, '1'));
  });

  afterAll(async () => app?.close());

  async function seedPrimaryRefunded(oid: number, ref: string, rid: string, now: Date) {
    return insertPayment(db, oid, {
      status: PAYMENT_STATUS.REFUNDED,
      stripePaymentId: ref,
      stripeRefundId: rid,
      refundStatus: PAYMENT_REFUND_STATUS.SUCCEEDED,
      paidAt: now,
      refundedAt: now,
    });
  }

  it('should block moderation, keep primary refunded in views, never promote B, and refund B via reconciliation', async () => {
    const [orderId] = await placeOrders(app, clientCookies, 1);
    const now = new Date();
    const pPrimary = await seedPrimaryRefunded(orderId, 'pi_prim_a', 're_prim_a', now);
    const pExcess = await insertPayment(db, orderId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_excess_b',
      paidAt: now,
    });
    await db
      .update(orders)
      .set({ status: ORDER_STATUS.AWAITING_CONFIRMATION, paidAt: now, settledPaymentId: pPrimary })
      .where(eq(orders.orderId, orderId));

    await postConfirm(app, managerCookies, orderId).expect(HttpStatus.CONFLICT);
    const mgr = await getManagerOrder(app, managerCookies, orderId).expect(HttpStatus.OK);
    const cli = await getApi(app, `${ORDERS_ROUTES.BASE}/${orderId}`)
      .set(COOKIE_HEADER, clientCookies)
      .expect(HttpStatus.OK);
    expect(mgr.body.payment?.state).toBe(PAYMENT_STATUS.REFUNDED);
    expect(cli.body.payment?.status).toBe(PAYMENT_STATUS.REFUNDED);

    gateway.refund.mockResolvedValueOnce(
      buildGatewayRefund({
        refundId: 're_excess_b',
        paymentRef: 'pi_excess_b',
        status: PAYMENT_REFUND_STATUS.SUCCEEDED,
      }),
    );
    await reconciliation.reconcileScheduled(new Date(now.getTime() + 10_000));
    await reconciliation.reconcileScheduled(new Date(now.getTime() + 60_000));

    expect(gateway.refund).toHaveBeenCalledTimes(1);
    expect(gateway.refund).toHaveBeenCalledWith('pi_excess_b');
    expect(await readPaymentStatus(db, pExcess)).toBe(PAYMENT_STATUS.REFUNDED);
    const [o1] = await db
      .select({ s: orders.settledPaymentId })
      .from(orders)
      .where(eq(orders.orderId, orderId));
    expect(o1.s).toBe(pPrimary);
  });

  it('should refund late duplicate B even after primary A is already refunded and never double-refund concurrently', async () => {
    const [orderId] = await placeOrders(app, clientCookies, 1);
    const now = new Date();
    const pPrimary = await seedPrimaryRefunded(orderId, 'pi_prim_done', 're_prim_done', now);
    const pLate = await insertPayment(db, orderId, { status: PAYMENT_STATUS.PENDING });
    const [lateRow] = await db
      .select({ sid: payments.checkoutSessionId })
      .from(payments)
      .where(eq(payments.paymentId, pLate));
    await setOrderStatus(db, orderId, ORDER_STATUS.DELIVERED);
    await db
      .update(orders)
      .set({ paidAt: now, settledPaymentId: pPrimary })
      .where(eq(orders.orderId, orderId));

    gateway.parseWebhook.mockReturnValue({
      type: PAYMENT_EVENT.PAID,
      orderId,
      sessionId: lateRow.sid,
      paymentRef: 'pi_late_b',
      amountMinor: VALID_ORDER_AMOUNT_MINOR,
      currency: PAYMENT_CURRENCY,
      paidAt: now,
    });
    gateway.refund.mockResolvedValue(
      buildGatewayRefund({
        refundId: 're_late_b',
        paymentRef: 'pi_late_b',
        status: PAYMENT_REFUND_STATUS.SUCCEEDED,
      }),
    );

    await Promise.all([
      postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK),
      postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK),
    ]);

    expect(gateway.refund).toHaveBeenCalledTimes(1);
    expect(gateway.refund).toHaveBeenCalledWith('pi_late_b');
    expect(await readPaymentStatus(db, pLate)).toBe(PAYMENT_STATUS.REFUNDED);
    const [o2] = await db
      .select({ s: orders.settledPaymentId })
      .from(orders)
      .where(eq(orders.orderId, orderId));
    expect(o2.s).toBe(pPrimary);
  });
});
