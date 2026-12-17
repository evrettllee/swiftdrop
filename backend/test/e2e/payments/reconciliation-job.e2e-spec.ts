import { ServiceUnavailableException } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { MANUAL_ASSIGNMENT_DEADLINE_MS } from '@/common/constants/orders.constants';
import { MS_PER_MINUTE } from '@/common/constants/time.constants';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_REFUND_STATUS } from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { payments } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { PaidOrderExpirationService } from '@/modules/orders/services/paid-order-expiration.service';
import {
  PAYMENT_RECONCILIATION_BATCH_SIZE,
  PAYMENT_RECONCILIATION_INTERVAL_MS,
} from '@/modules/payments/constants/payments.constants';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { PaymentReconciliationService } from '@/modules/payments/services/payment-reconciliation.service';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import { APP_HOOK_TIMEOUT_MS } from '@test/support/constants';
import { markPaidConfirmedOrder } from '@test/support/expiration';
import { placeOrders, readOrderStatus, setOrderStatus } from '@test/support/orders';
import {
  buildGatewayRefund,
  createGatewayMock,
  insertPayment,
  PAYMENT_REF,
  readPaymentStatus,
  resetGatewayMock,
} from '@test/support/payments';
import { resetServiceArea } from '@test/support/pricing';

describe('Scheduled reconciliation, concurrency and batching (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let reconciliation: PaymentReconciliationService;
  let expiration: PaidOrderExpirationService;
  let cookies: string;
  const getRoute = jest.fn();
  const gateway = createGatewayMock();

  beforeAll(async () => {
    app = await createTestApp([
      { token: OsrmService, useValue: { getRoute } },
      { token: PaymentGateway, useValue: gateway },
    ]);
    db = app.get<Database>(DRIZZLE);
    reconciliation = app.get(PaymentReconciliationService);
    expiration = app.get(PaidOrderExpirationService);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    resetGatewayMock(gateway);
    ({ cookies } = await registerUser(app));
  });

  afterAll(async () => {
    await app.close();
  });

  it('should keep expired order cancelled when refund is pending and settle cleanly later', async () => {
    const [orderId] = await placeOrders(app, cookies, 1);
    const paymentId = await markPaidConfirmedOrder(
      db,
      orderId,
      new Date(Date.now() - MANUAL_ASSIGNMENT_DEADLINE_MS - MS_PER_MINUTE),
    );
    gateway.refund.mockResolvedValueOnce(
      buildGatewayRefund({
        refundId: 're_exp_pend',
        paymentRef: `${PAYMENT_REF}_${orderId}`,
        status: PAYMENT_REFUND_STATUS.PENDING,
      }),
    );

    await expect(expiration.expireEligible()).resolves.toBe(1);
    expect(await readOrderStatus(db, orderId)).toBe(ORDER_STATUS.CANCELLED);
    expect(await readPaymentStatus(db, paymentId)).toBe(PAYMENT_STATUS.PAID);

    gateway.getRefund.mockResolvedValueOnce(
      buildGatewayRefund({
        refundId: 're_exp_pend',
        paymentRef: `${PAYMENT_REF}_${orderId}`,
        status: PAYMENT_REFUND_STATUS.SUCCEEDED,
      }),
    );
    const summary = await reconciliation.reconcileScheduled(
      new Date(Date.now() + PAYMENT_RECONCILIATION_INTERVAL_MS + 1000),
    );
    expect(summary).toMatchObject({ processedCount: 1, confirmedCount: 1 });
    expect(await readPaymentStatus(db, paymentId)).toBe(PAYMENT_STATUS.REFUNDED);
  });

  it('should prevent duplicate work under concurrent scheduled runs and repeated CLI calls', async () => {
    const [o1, o2] = await placeOrders(app, cookies, 2);
    await setOrderStatus(db, o1, ORDER_STATUS.CANCELLED);
    await setOrderStatus(db, o2, ORDER_STATUS.CANCELLED);
    const p1 = await insertPayment(db, o1, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_c1',
    });
    const p2 = await insertPayment(db, o2, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_c2',
    });

    const [a, b] = await Promise.all([
      reconciliation.reconcileScheduled(),
      reconciliation.reconcileScheduled(),
    ]);
    expect(a.processedCount + b.processedCount).toBe(2);
    expect(gateway.refund).toHaveBeenCalledTimes(2);
    expect(await readPaymentStatus(db, p1)).toBe(PAYMENT_STATUS.REFUNDED);
    expect(await readPaymentStatus(db, p2)).toBe(PAYMENT_STATUS.REFUNDED);

    expect(await reconciliation.reconcileCancelledOrders()).toMatchObject({ processedCount: 0 });
  });

  it(
    'should enforce 50-record scheduled batch limit and prevent starvation by failed/backoff rows',
    async () => {
      const totalOrders = PAYMENT_RECONCILIATION_BATCH_SIZE + 2;
      const orderIds = await placeOrders(app, cookies, totalOrders);
      const now = new Date('2026-12-10T10:00:00Z');

      for (const [index, oid] of orderIds.entries()) {
        await setOrderStatus(db, oid, ORDER_STATUS.CANCELLED);
        await insertPayment(db, oid, {
          status: PAYMENT_STATUS.PAID,
          stripePaymentId: `pi_batch_${index}`,
          createdAt: new Date(now.getTime() + index * 1000),
          refundRequiresReview: index === 0,
        });
      }

      gateway.refund.mockRejectedValueOnce(new ServiceUnavailableException('transient'));
      const firstBatch = await reconciliation.reconcileScheduled(now);
      expect(firstBatch.processedCount).toBe(PAYMENT_RECONCILIATION_BATCH_SIZE);
      expect(firstBatch.confirmedCount).toBe(PAYMENT_RECONCILIATION_BATCH_SIZE - 1);
      expect(firstBatch.failedCount).toBe(1);

      const remainingBeforeRetry = await reconciliation.reconcileScheduled(
        new Date(now.getTime() + 1000),
      );
      expect(remainingBeforeRetry.processedCount).toBe(1);
      expect(remainingBeforeRetry.confirmedCount).toBe(1);

      const [failedRow] = await db
        .select()
        .from(payments)
        .where(eq(payments.stripePaymentId, 'pi_batch_1'));
      expect(failedRow.refundAttemptCount).toBe(1);
      expect(failedRow.refundNextRetryAt).not.toBeNull();
    },
    APP_HOOK_TIMEOUT_MS,
  );
});
