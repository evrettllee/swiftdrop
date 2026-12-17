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
import { REFUND_FAILURE_CODES } from '@/modules/payments/constants/payments.constants';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { PaymentReconciliationService } from '@/modules/payments/services/payment-reconciliation.service';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import { APP_HOOK_TIMEOUT_MS } from '@test/support/constants';
import { cancelOrder, type Cookies, placeOrders, setOrderStatus } from '@test/support/orders';
import {
  buildGatewayRefund,
  createGatewayMock,
  insertPayment,
  readPaymentStatus,
  resetGatewayMock,
} from '@test/support/payments';
import { resetServiceArea } from '@test/support/pricing';

describe('Ambiguous review release on cancellation and expiration (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let reconciliation: PaymentReconciliationService;
  let clientCookies: Cookies;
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
  });

  afterAll(async () => {
    await app?.close();
  });

  it('should refund ambiguous payments upon cancel and recovery without bypassing other holds', async () => {
    const [cancelId, recoverId] = await placeOrders(app, clientCookies, 2);
    const sameAt = new Date();
    for (const oid of [cancelId, recoverId]) {
      await db
        .update(orders)
        .set({ status: ORDER_STATUS.AWAITING_CONFIRMATION, paidAt: sameAt, settledPaymentId: null })
        .where(eq(orders.orderId, oid));
    }
    const c1 = await insertPayment(db, cancelId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_cancel_1',
      paidAt: sameAt,
    });
    const c2 = await insertPayment(db, cancelId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_cancel_2',
      paidAt: sameAt,
    });
    const r1 = await insertPayment(db, recoverId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_rec_1',
      paidAt: sameAt,
    });
    const r2 = await insertPayment(db, recoverId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_rec_2',
      paidAt: sameAt,
    });
    const keptBlocked = await insertPayment(db, recoverId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_other_review',
      paidAt: new Date(sameAt.getTime() + 1000),
      refundRequiresReview: true,
      refundFailureCode: REFUND_FAILURE_CODES.RETRY_EXHAUSTED,
    });

    await reconciliation.reconcileScheduled(new Date(sameAt.getTime() + 10_000));
    expect(gateway.refund).not.toHaveBeenCalled();

    gateway.refund
      .mockResolvedValueOnce(
        buildGatewayRefund({
          refundId: 're_c1',
          paymentRef: 'pi_cancel_1',
          status: PAYMENT_REFUND_STATUS.SUCCEEDED,
        }),
      )
      .mockResolvedValueOnce(
        buildGatewayRefund({
          refundId: 're_c2',
          paymentRef: 'pi_cancel_2',
          status: PAYMENT_REFUND_STATUS.SUCCEEDED,
        }),
      );
    await cancelOrder(app, clientCookies, cancelId).expect(HttpStatus.OK);
    expect(await readPaymentStatus(db, c1)).toBe(PAYMENT_STATUS.REFUNDED);
    expect(await readPaymentStatus(db, c2)).toBe(PAYMENT_STATUS.REFUNDED);

    await setOrderStatus(db, recoverId, ORDER_STATUS.CANCELLED);
    gateway.refund
      .mockResolvedValueOnce(
        buildGatewayRefund({
          refundId: 're_r1',
          paymentRef: 'pi_rec_1',
          status: PAYMENT_REFUND_STATUS.SUCCEEDED,
        }),
      )
      .mockResolvedValueOnce(
        buildGatewayRefund({
          refundId: 're_r2',
          paymentRef: 'pi_rec_2',
          status: PAYMENT_REFUND_STATUS.SUCCEEDED,
        }),
      );
    await reconciliation.reconcileScheduled(new Date(sameAt.getTime() + 20_000));
    expect(await readPaymentStatus(db, r1)).toBe(PAYMENT_STATUS.REFUNDED);
    expect(await readPaymentStatus(db, r2)).toBe(PAYMENT_STATUS.REFUNDED);
    expect(await readPaymentStatus(db, keptBlocked)).toBe(PAYMENT_STATUS.PAID);
  });
});
