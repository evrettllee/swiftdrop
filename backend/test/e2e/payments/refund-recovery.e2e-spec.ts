import { ServiceUnavailableException } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_REFUND_STATUS } from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orders } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { PaymentReconciliationService } from '@/modules/payments/services/payment-reconciliation.service';
import { PaymentRefundService } from '@/modules/payments/services/payment-refund.service';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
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

describe('Refund timeout recovery and duplicate active-order payments (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let refunds: PaymentRefundService;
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
    refunds = app.get(PaymentRefundService);
    reconciliation = app.get(PaymentReconciliationService);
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

  it('should discover provider refund via listRefunds after timeout without creating a duplicate', async () => {
    await setOrderStatus(db, orderId, ORDER_STATUS.CANCELLED);
    const paymentId = await insertPayment(db, orderId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: PAYMENT_REF,
    });
    gateway.refund.mockRejectedValueOnce(
      new ServiceUnavailableException('timeout after Stripe created refund'),
    );

    await expect(
      refunds.processRefund(paymentId, { throwOnTransientFailure: false }),
    ).resolves.toBe('failed');
    expect(gateway.refund).toHaveBeenCalledTimes(1);

    gateway.listRefunds.mockResolvedValueOnce([
      buildGatewayRefund({ refundId: 're_timeout_1', status: PAYMENT_REFUND_STATUS.SUCCEEDED }),
    ]);
    await expect(reconciliation.reconcileCancelledOrders()).resolves.toMatchObject({
      confirmedCount: 1,
    });
    expect(gateway.refund).toHaveBeenCalledTimes(1);
    expect(gateway.listRefunds).toHaveBeenCalledWith(PAYMENT_REF);
    expect(await readPaymentStatus(db, paymentId)).toBe(PAYMENT_STATUS.REFUNDED);
  });

  it('should recover without duplicate createRefund when DB loses stripeRefundId and keep active retained payment', async () => {
    await setOrderStatus(db, orderId, ORDER_STATUS.CONFIRMED);
    const keptId = await insertPayment(db, orderId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_kept',
    });
    const dupId = await insertPayment(db, orderId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_dup',
      refundInitiatedAt: new Date(),
    });
    await db.update(orders).set({ settledPaymentId: keptId }).where(eq(orders.orderId, orderId));
    gateway.listRefunds.mockResolvedValueOnce([
      buildGatewayRefund({
        refundId: 're_dup_recovered',
        paymentRef: 'pi_dup',
        status: PAYMENT_REFUND_STATUS.SUCCEEDED,
      }),
    ]);

    await expect(reconciliation.reconcileCancelledOrders()).resolves.toMatchObject({
      orderCount: 1,
      confirmedCount: 1,
    });
    expect(gateway.refund).not.toHaveBeenCalled();
    expect(await readPaymentStatus(db, keptId)).toBe(PAYMENT_STATUS.PAID);
    expect(await readPaymentStatus(db, dupId)).toBe(PAYMENT_STATUS.REFUNDED);
    expect(await readOrderStatus(db, orderId)).toBe(ORDER_STATUS.CONFIRMED);
  });
});
