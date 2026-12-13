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
import {
  PAYMENT_EVENT,
  PAYMENT_RECONCILIATION_CLAIM_LEASE_MS,
} from '@/modules/payments/constants/payments.constants';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { PaymentReconciliationService } from '@/modules/payments/services/payment-reconciliation.service';
import { PaymentRefundService } from '@/modules/payments/services/payment-refund.service';
import { claimPaymentForReconciliation } from '@/modules/payments/utils/reconciliation-claim';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import { placeOrders, readOrderStatus, setOrderStatus } from '@test/support/orders';
import {
  buildGatewayRefund,
  createGatewayMock,
  insertPayment,
  postWebhook,
  readPaymentStatus,
  resetGatewayMock,
  WEBHOOK_SIGNATURE,
} from '@test/support/payments';
import { resetServiceArea } from '@test/support/pricing';

describe('Reconciliation JIT claim lease and stale worker safety (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let reconciliation: PaymentReconciliationService;
  let refunds: PaymentRefundService;
  let orderId: number;
  const getRoute = jest.fn();
  const gateway = createGatewayMock();

  beforeAll(async () => {
    app = await createTestApp([
      { token: OsrmService, useValue: { getRoute } },
      { token: PaymentGateway, useValue: gateway },
    ]);
    db = app.get<Database>(DRIZZLE);
    reconciliation = app.get(PaymentReconciliationService);
    refunds = app.get(PaymentRefundService);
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

  it('should prevent stale worker refund or overwrite after lease expiration, reclaim, or webhook completion', async () => {
    await setOrderStatus(db, orderId, ORDER_STATUS.CANCELLED);
    const pid = await insertPayment(db, orderId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_lease_1',
    });
    const t0 = new Date('2026-12-10T10:00:00Z');
    const c1 = await claimPaymentForReconciliation(db, pid, {
      now: t0,
      ignoreRetrySchedule: false,
    });
    if (!c1) {
      throw new Error('Expected initial JIT claim');
    }

    expect(
      await claimPaymentForReconciliation(db, pid, {
        now: new Date(t0.getTime() + 1000),
        ignoreRetrySchedule: false,
      }),
    ).toBeNull();

    const tExpired = new Date(t0.getTime() + PAYMENT_RECONCILIATION_CLAIM_LEASE_MS + 1000);
    const pendingRe = buildGatewayRefund({
      refundId: 're_w2',
      paymentRef: 'pi_lease_1',
      status: PAYMENT_REFUND_STATUS.PENDING,
      createdAt: tExpired,
    });
    gateway.refund.mockResolvedValueOnce(pendingRe);
    await expect(reconciliation.reconcileScheduled(tExpired)).resolves.toMatchObject({
      pendingCount: 1,
    });

    await expect(
      refunds.processRefund(pid, {
        checkExistingRefunds: true,
        allowCreateRefund: true,
        expectedClaimAt: c1.claimAt,
        now: t0,
      }),
    ).resolves.toBe('skipped');
    expect(gateway.refund).toHaveBeenCalledTimes(1);
    expect(gateway.getRefund).not.toHaveBeenCalled();

    gateway.parseWebhook.mockReturnValueOnce({
      type: PAYMENT_EVENT.REFUND,
      eventType: 'refund.updated',
      eventCreatedAt: new Date(tExpired.getTime() + 5000),
      refund: buildGatewayRefund({ refundId: 're_w2', paymentRef: 'pi_lease_1' }),
    });
    await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);
    expect(await readPaymentStatus(db, pid)).toBe(PAYMENT_STATUS.REFUNDED);
  });

  it('should refuse refunding sole retained payment when earlier duplicate becomes refunded after selection', async () => {
    await setOrderStatus(db, orderId, ORDER_STATUS.CONFIRMED);
    const p1 = await insertPayment(db, orderId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_keep',
    });
    const p2 = await insertPayment(db, orderId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_dup',
    });
    const t0 = new Date('2026-12-10T11:00:00Z');
    const staleClaim = await claimPaymentForReconciliation(db, p2, {
      now: t0,
      ignoreRetrySchedule: false,
    });
    if (!staleClaim || !staleClaim.isDuplicatePaid) {
      throw new Error('Expected duplicate JIT claim');
    }

    gateway.parseWebhook.mockReturnValueOnce({
      type: PAYMENT_EVENT.REFUND,
      eventType: 'refund.updated',
      eventCreatedAt: t0,
      refund: buildGatewayRefund({ refundId: 're_keep_ext', paymentRef: 'pi_keep' }),
    });
    await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);
    expect(await readOrderStatus(db, orderId)).toBe(ORDER_STATUS.CONFIRMED);
    expect(await readPaymentStatus(db, p1)).toBe(PAYMENT_STATUS.REFUNDED);
    const args = {
      checkExistingRefunds: true,
      allowCreateRefund: true,
      expectedClaimAt: staleClaim.claimAt,
      now: t0,
    };
    await expect(refunds.processRefund(p2, args)).resolves.toBe('skipped');
    await expect(
      reconciliation.reconcileScheduled(new Date(t0.getTime() + 500_000)),
    ).resolves.toMatchObject({ processedCount: 0 });
    expect(gateway.refund).not.toHaveBeenCalled();
    const [p2Row] = await db.select().from(payments).where(eq(payments.paymentId, p2));
    expect(p2Row).toMatchObject({ status: PAYMENT_STATUS.PAID, refundInitiatedAt: null });
  });
});
