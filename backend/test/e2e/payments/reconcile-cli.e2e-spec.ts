import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { eq } from 'drizzle-orm';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_REFUND_STATUS } from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { payments } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { PaymentsReconcileModule } from '@/modules/payments/payments-reconcile.module';
import { PaymentReconciliationService } from '@/modules/payments/services/payment-reconciliation.service';
import { runPaymentReconciliation } from '@/modules/payments/utils/reconciliation-runner';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import { placeOrders, setOrderStatus } from '@test/support/orders';
import {
  buildGatewayRefund,
  createGatewayMock,
  insertPayment,
  readPaymentStatus,
  resetGatewayMock,
} from '@test/support/payments';
import { resetServiceArea } from '@test/support/pricing';

describe('Manual CLI payment reconciliation (e2e)', () => {
  const gateway = createGatewayMock();
  const getRoute = jest.fn();

  it('should process populated states deterministically, return exit code 1 on failure, and 0 once clean', async () => {
    jest.spyOn(Logger, 'log').mockImplementation(() => undefined);
    const seedApp = await createTestApp([{ token: OsrmService, useValue: { getRoute } }]);
    const db = seedApp.get<Database>(DRIZZLE);
    let awaitId = 0;
    let pendId = 0;
    let failId = 0;
    let reviewId = 0;
    let doneId = 0;

    try {
      await resetServiceArea(db, getRoute);
      resetGatewayMock(gateway);
      const { cookies } = await registerUser(seedApp);
      const [o1, o2, o3, o4, o5] = await placeOrders(seedApp, cookies, 5);
      for (const oid of [o1, o2, o3, o4, o5]) {
        await setOrderStatus(db, oid, ORDER_STATUS.CANCELLED);
      }

      awaitId = await insertPayment(db, o1, {
        status: PAYMENT_STATUS.PAID,
        stripePaymentId: 'pi_cli_1',
      });
      pendId = await insertPayment(db, o2, {
        status: PAYMENT_STATUS.PAID,
        stripePaymentId: 'pi_cli_2',
        stripeRefundId: 're_cli_2',
        refundStatus: PAYMENT_REFUND_STATUS.PENDING,
      });
      failId = await insertPayment(db, o3, {
        status: PAYMENT_STATUS.PAID,
        stripePaymentId: 'pi_cli_3',
        stripeRefundId: 're_cli_3',
        refundStatus: PAYMENT_REFUND_STATUS.PENDING,
      });
      reviewId = await insertPayment(db, o4, {
        status: PAYMENT_STATUS.PAID,
        stripePaymentId: 'pi_cli_4',
        refundStatus: PAYMENT_REFUND_STATUS.FAILED,
        refundRequiresReview: true,
      });
      doneId = await insertPayment(db, o5, {
        status: PAYMENT_STATUS.REFUNDED,
        stripePaymentId: 'pi_cli_5',
        stripeRefundId: 're_cli_5',
        refundStatus: PAYMENT_REFUND_STATUS.SUCCEEDED,
      });
    } finally {
      await seedApp.close();
    }

    gateway.refund.mockResolvedValueOnce(
      buildGatewayRefund({
        refundId: 're_cli_1',
        paymentRef: 'pi_cli_1',
        status: PAYMENT_REFUND_STATUS.SUCCEEDED,
      }),
    );
    gateway.getRefund
      .mockResolvedValueOnce(
        buildGatewayRefund({
          refundId: 're_cli_2',
          paymentRef: 'pi_cli_2',
          status: PAYMENT_REFUND_STATUS.PENDING,
        }),
      )
      .mockResolvedValueOnce(
        buildGatewayRefund({
          refundId: 're_cli_3',
          paymentRef: 'pi_cli_3',
          status: PAYMENT_REFUND_STATUS.FAILED,
          failureReason: 'declined',
        }),
      );

    const cliModule = await Test.createTestingModule({ imports: [PaymentsReconcileModule] })
      .overrideProvider(PaymentGateway)
      .useValue(gateway)
      .compile();
    const cliDb = cliModule.get<Database>(DRIZZLE);
    const reconciler = cliModule.get(PaymentReconciliationService);

    try {
      await expect(runPaymentReconciliation(reconciler)).resolves.toBe(1);
      expect(await readPaymentStatus(cliDb, awaitId)).toBe(PAYMENT_STATUS.REFUNDED);
      expect(await readPaymentStatus(cliDb, pendId)).toBe(PAYMENT_STATUS.PAID);
      expect(await readPaymentStatus(cliDb, failId)).toBe(PAYMENT_STATUS.PAID);
      expect(await readPaymentStatus(cliDb, reviewId)).toBe(PAYMENT_STATUS.PAID);
      expect(await readPaymentStatus(cliDb, doneId)).toBe(PAYMENT_STATUS.REFUNDED);
      const [failRow] = await cliDb.select().from(payments).where(eq(payments.paymentId, failId));
      expect(failRow.refundRequiresReview).toBe(true);

      gateway.getRefund.mockResolvedValueOnce(
        buildGatewayRefund({
          refundId: 're_cli_2',
          paymentRef: 'pi_cli_2',
          status: PAYMENT_REFUND_STATUS.SUCCEEDED,
        }),
      );
      await expect(runPaymentReconciliation(reconciler)).resolves.toBe(0);
      expect(await readPaymentStatus(cliDb, pendId)).toBe(PAYMENT_STATUS.REFUNDED);
      await expect(reconciler.reconcileCancelledOrders()).resolves.toMatchObject({
        processedCount: 0,
      });
    } finally {
      await cliModule.close();
      jest.restoreAllMocks();
    }
  });
});
