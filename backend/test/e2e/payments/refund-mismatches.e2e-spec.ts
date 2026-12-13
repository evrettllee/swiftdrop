import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_REFUND_STATUS } from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { payments } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { REFUND_FAILURE_CODES } from '@/modules/payments/constants/payments.constants';
import { PaymentRefundService } from '@/modules/payments/services/payment-refund.service';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import { placeOrders, setOrderStatus } from '@test/support/orders';
import {
  buildGatewayRefund,
  createGatewayMock,
  insertPayment,
  PAYMENT_REF,
  resetGatewayMock,
} from '@test/support/payments';
import { resetServiceArea } from '@test/support/pricing';

describe('Refund discrepancies and validation rejections (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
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
    refunds = app.get(PaymentRefundService);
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

  const readPayment = async (paymentId: number) =>
    (await db.select().from(payments).where(eq(payments.paymentId, paymentId)))[0];

  it.each([
    [
      'partial refund',
      buildGatewayRefund({ amountMinor: 150 }),
      REFUND_FAILURE_CODES.PARTIAL_REFUND,
    ],
    [
      'currency mismatch',
      buildGatewayRefund({ currency: 'eur' }),
      REFUND_FAILURE_CODES.CURRENCY_MISMATCH,
    ],
    [
      'payment intent mismatch',
      buildGatewayRefund({ paymentRef: 'pi_other' }),
      REFUND_FAILURE_CODES.PAYMENT_INTENT_MISMATCH,
    ],
    [
      'canceled refund',
      buildGatewayRefund({ status: PAYMENT_REFUND_STATUS.CANCELED }),
      REFUND_FAILURE_CODES.CANCELED,
    ],
  ])(
    'should never mark refunded on %s and escalate for review',
    async (_, badRefund, expectedCode) => {
      const paymentId = await insertPayment(db, orderId, {
        status: PAYMENT_STATUS.PAID,
        stripePaymentId: PAYMENT_REF,
      });
      gateway.refund.mockResolvedValueOnce(badRefund);

      await expect(refunds.refundPayment(paymentId)).resolves.toBe(false);
      expect(await readPayment(paymentId)).toMatchObject({
        status: PAYMENT_STATUS.PAID,
        refundedAt: null,
        refundRequiresReview: true,
        refundFailureCode: expectedCode,
      });
    },
  );

  it('should escalate missing provider reference without calling Stripe', async () => {
    const paymentId = await insertPayment(db, orderId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: null,
    });

    await expect(
      refunds.processRefund(paymentId, { throwOnTransientFailure: false }),
    ).resolves.toBe('failed');
    expect(gateway.refund).not.toHaveBeenCalled();
    expect(await readPayment(paymentId)).toMatchObject({
      status: PAYMENT_STATUS.PAID,
      refundRequiresReview: true,
      refundFailureCode: REFUND_FAILURE_CODES.MISSING_PAYMENT_REF,
    });
  });
});
