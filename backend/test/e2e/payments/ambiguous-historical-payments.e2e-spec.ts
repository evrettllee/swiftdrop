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
import { REFUND_FAILURE_CODES } from '@/modules/payments/constants/payments.constants';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { PaymentReconciliationService } from '@/modules/payments/services/payment-reconciliation.service';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import { APP_HOOK_TIMEOUT_MS } from '@test/support/constants';
import { getManagerOrder } from '@test/support/manager';
import { postConfirm } from '@test/support/manager-assignment';
import { type Cookies, placeOrders, setOrderStatus } from '@test/support/orders';
import {
  buildGatewayRefund,
  createGatewayMock,
  insertPayment,
  readPaymentStatus,
  resetGatewayMock,
} from '@test/support/payments';
import { resetServiceArea } from '@test/support/pricing';
import { createRoleSession } from '@test/support/profile';

describe('Ambiguous historical payments without settledPaymentId (e2e)', () => {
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

  afterAll(async () => {
    await app?.close();
  });

  it('should escalate ambiguous identical-paidAt PAID rows without refunds, block confirm, and stop retries', async () => {
    const [orderId] = await placeOrders(app, clientCookies, 1);
    const sameAt = new Date();
    await db
      .update(orders)
      .set({ status: ORDER_STATUS.AWAITING_CONFIRMATION, paidAt: sameAt, settledPaymentId: null })
      .where(eq(orders.orderId, orderId));
    const p1 = await insertPayment(db, orderId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_t1',
      paidAt: sameAt,
    });
    const p2 = await insertPayment(db, orderId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_t2',
      paidAt: sameAt,
    });

    await postConfirm(app, managerCookies, orderId).expect(HttpStatus.CONFLICT);
    const run1 = await reconciliation.reconcileScheduled(new Date(sameAt.getTime() + 10_000));
    const run2 = await reconciliation.reconcileScheduled(new Date(sameAt.getTime() + 600_000));

    expect(run1.processedCount).toBe(2);
    expect(run2.processedCount).toBe(0);
    expect(gateway.refund).not.toHaveBeenCalled();
    expect(await readPaymentStatus(db, p1)).toBe(PAYMENT_STATUS.PAID);
    expect(await readPaymentStatus(db, p2)).toBe(PAYMENT_STATUS.PAID);
    const rows = await db.select().from(payments).where(eq(payments.orderId, orderId));
    expect(
      rows.every(
        (r) =>
          r.refundRequiresReview &&
          r.refundNextRetryAt === null &&
          r.refundFailureCode === REFUND_FAILURE_CODES.AMBIGUOUS_SETTLEMENT,
      ),
    ).toBe(true);
    const details = await getManagerOrder(app, managerCookies, orderId).expect(HttpStatus.OK);
    expect(details.body.payment.refundRequiresReview).toBe(true);
  });

  it('should escalate mixed PAID and REFUNDED rows and resolve unambiguous historical paidAt', async () => {
    const [mixedId, resolvedOrderId] = await placeOrders(app, clientCookies, 2);
    const now = new Date();
    await setOrderStatus(db, mixedId, ORDER_STATUS.CONFIRMED);
    const p1 = await insertPayment(db, mixedId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_mix1',
      paidAt: now,
    });
    await insertPayment(db, mixedId, {
      status: PAYMENT_STATUS.REFUNDED,
      stripePaymentId: 'pi_mix2',
      paidAt: now,
      refundedAt: now,
    });

    const tPrimary = new Date('2026-12-16T10:00:00Z');
    const tDup = new Date('2026-12-16T10:02:00Z');
    await db
      .update(orders)
      .set({ status: ORDER_STATUS.CONFIRMED, paidAt: tPrimary, settledPaymentId: null })
      .where(eq(orders.orderId, resolvedOrderId));
    const pEarly = await insertPayment(db, resolvedOrderId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_dup_early',
      paidAt: tDup,
    });
    const pWin = await insertPayment(db, resolvedOrderId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_win_late',
      paidAt: tPrimary,
    });
    gateway.refund.mockResolvedValueOnce(
      buildGatewayRefund({
        refundId: 're_dup_early',
        paymentRef: 'pi_dup_early',
        status: PAYMENT_REFUND_STATUS.SUCCEEDED,
      }),
    );

    await reconciliation.reconcileScheduled(new Date(now.getTime() + 10_000));
    expect(gateway.refund).toHaveBeenCalledTimes(1);
    expect(gateway.refund).toHaveBeenCalledWith('pi_dup_early');
    expect(await readPaymentStatus(db, p1)).toBe(PAYMENT_STATUS.PAID);
    const [row1] = await db.select().from(payments).where(eq(payments.paymentId, p1));
    expect(row1).toMatchObject({
      refundRequiresReview: true,
      refundFailureCode: REFUND_FAILURE_CODES.AMBIGUOUS_SETTLEMENT,
    });
    expect(await readPaymentStatus(db, pEarly)).toBe(PAYMENT_STATUS.REFUNDED);
    expect(await readPaymentStatus(db, pWin)).toBe(PAYMENT_STATUS.PAID);
    const [resolvedOrder] = await db
      .select({ s: orders.settledPaymentId })
      .from(orders)
      .where(eq(orders.orderId, resolvedOrderId));
    expect(resolvedOrder.s).toBe(pWin);
  });
});
