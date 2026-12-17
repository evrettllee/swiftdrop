import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { payments } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import {
  CHECKOUT_SESSION_STATUS,
  PAYMENT_CURRENCY,
  PAYMENT_RECONCILIATION_CLAIM_LEASE_MS,
  SESSION_EXPIRE_RESULT,
} from '@/modules/payments/constants/payments.constants';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { PaymentReconciliationService } from '@/modules/payments/services/payment-reconciliation.service';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import { placeOrders, setOrderStatus } from '@test/support/orders';
import {
  createGatewayMock,
  insertPayment,
  resetGatewayMock,
  VALID_ORDER_AMOUNT_MINOR,
} from '@test/support/payments';
import { resetServiceArea } from '@test/support/pricing';

describe('Pending payment scheduled reconciliation (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let reconciliation: PaymentReconciliationService;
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
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    resetGatewayMock(gateway);
    const registered = await registerUser(app);
    [orderId] = await placeOrders(app, registered.cookies, 1);
    await setOrderStatus(db, orderId, ORDER_STATUS.CANCELLED);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should transition expired unpaid session to failed, clear refundNextRetryAt, and skip future runs', async () => {
    const now = new Date('2026-12-10T10:00:00Z');
    const paymentId = await insertPayment(db, orderId, {
      status: PAYMENT_STATUS.PENDING,
      checkoutSessionId: 'cs_expired_unpaid',
    });
    gateway.expireCheckoutSession.mockResolvedValueOnce(SESSION_EXPIRE_RESULT.NOT_OPEN);
    gateway.getCheckoutSession.mockResolvedValueOnce({
      orderId,
      amountMinor: VALID_ORDER_AMOUNT_MINOR,
      currency: PAYMENT_CURRENCY,
      status: CHECKOUT_SESSION_STATUS.EXPIRED,
      isPaid: false,
      paymentRef: null,
    });

    const summary = await reconciliation.reconcileScheduled(now);

    expect(summary).toMatchObject({
      processedCount: 1,
      failedCount: 0,
      outcomes: { failed: 1, refunded: 0, left_pending: 0 },
    });
    expect(gateway.refund).not.toHaveBeenCalled();

    const [row] = await db.select().from(payments).where(eq(payments.paymentId, paymentId));
    expect(row).toMatchObject({
      status: PAYMENT_STATUS.FAILED,
      refundNextRetryAt: null,
      refundLastCheckedAt: now,
      refundInitiatedAt: null,
      stripeRefundId: null,
    });

    const later = new Date(now.getTime() + PAYMENT_RECONCILIATION_CLAIM_LEASE_MS + 1000);
    await expect(reconciliation.reconcileScheduled(later)).resolves.toMatchObject({
      processedCount: 0,
    });
  });

  it('should keep refundNextRetryAt when session stays pending and allow retry after claim lease', async () => {
    const now = new Date('2026-12-10T11:00:00Z');
    const paymentId = await insertPayment(db, orderId, {
      status: PAYMENT_STATUS.PENDING,
      checkoutSessionId: 'cs_retryable_open',
    });
    gateway.expireCheckoutSession.mockResolvedValueOnce(SESSION_EXPIRE_RESULT.NOT_OPEN);
    gateway.getCheckoutSession.mockRejectedValueOnce(new Error('temporary Stripe outage'));

    await expect(reconciliation.reconcileScheduled(now)).resolves.toMatchObject({
      processedCount: 1,
      pendingCount: 1,
      outcomes: { failed: 0, refunded: 0, left_pending: 1 },
    });

    const [pendingRow] = await db.select().from(payments).where(eq(payments.paymentId, paymentId));
    expect(pendingRow.status).toBe(PAYMENT_STATUS.PENDING);
    expect(pendingRow.refundNextRetryAt?.getTime()).toBe(
      now.getTime() + PAYMENT_RECONCILIATION_CLAIM_LEASE_MS,
    );

    gateway.expireCheckoutSession.mockResolvedValueOnce(SESSION_EXPIRE_RESULT.EXPIRED);
    const afterLease = new Date(now.getTime() + PAYMENT_RECONCILIATION_CLAIM_LEASE_MS + 1);
    await expect(reconciliation.reconcileScheduled(afterLease)).resolves.toMatchObject({
      processedCount: 1,
      outcomes: { failed: 1, refunded: 0, left_pending: 0 },
    });

    const [failedRow] = await db.select().from(payments).where(eq(payments.paymentId, paymentId));
    expect(failedRow).toMatchObject({ status: PAYMENT_STATUS.FAILED, refundNextRetryAt: null });
  });
});
