import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_REFUND_STATUS } from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orders } from '@/database/schema';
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

  afterAll(async () => app?.close());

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

    const staleArgs = {
      checkExistingRefunds: true,
      allowCreateRefund: true,
      expectedClaimAt: c1.claimAt,
      now: t0,
    };
    await expect(refunds.processRefund(pid, staleArgs)).resolves.toBe('skipped');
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

  it('should keep settledPaymentId authoritative, allow excess duplicate refund, and guard stale workers when primary is externally refunded', async () => {
    await setOrderStatus(db, orderId, ORDER_STATUS.CONFIRMED);
    const [p1, p2] = await Promise.all([
      insertPayment(db, orderId, { status: PAYMENT_STATUS.PAID, stripePaymentId: 'pi_keep' }),
      insertPayment(db, orderId, { status: PAYMENT_STATUS.PAID, stripePaymentId: 'pi_dup' }),
    ]);
    await db.update(orders).set({ settledPaymentId: p1 }).where(eq(orders.orderId, orderId));
    const t0 = new Date('2026-12-10T11:00:00Z');
    const c1 = await claimPaymentForReconciliation(db, p2, { now: t0, ignoreRetrySchedule: false });
    if (!c1 || !c1.isDuplicatePaid) {
      throw new Error('Expected duplicate JIT claim');
    }

    gateway.parseWebhook.mockReturnValueOnce({
      type: PAYMENT_EVENT.REFUND,
      eventType: 'refund.updated',
      eventCreatedAt: t0,
      refund: buildGatewayRefund({ refundId: 're_keep_ext', paymentRef: 'pi_keep' }),
    });
    await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);
    expect(await readOrderStatus(db, orderId)).toBe(ORDER_STATUS.CANCELLED);
    expect(await readPaymentStatus(db, p1)).toBe(PAYMENT_STATUS.REFUNDED);

    const tReclaim = new Date(t0.getTime() + PAYMENT_RECONCILIATION_CLAIM_LEASE_MS + 1000);
    gateway.refund.mockResolvedValueOnce(
      buildGatewayRefund({
        refundId: 're_dup_rec',
        paymentRef: 'pi_dup',
        status: PAYMENT_REFUND_STATUS.SUCCEEDED,
        createdAt: tReclaim,
      }),
    );
    await expect(reconciliation.reconcileScheduled(tReclaim)).resolves.toMatchObject({
      confirmedCount: 1,
    });
    const args = {
      checkExistingRefunds: true,
      allowCreateRefund: true,
      expectedClaimAt: c1.claimAt,
      now: t0,
    };
    await expect(refunds.processRefund(p2, args)).resolves.toBe('skipped');
    expect(gateway.refund).toHaveBeenCalledTimes(1);
    expect(gateway.refund).toHaveBeenCalledWith('pi_dup');
    expect(await readPaymentStatus(db, p2)).toBe(PAYMENT_STATUS.REFUNDED);
  });
});
