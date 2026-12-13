import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import {
  PAYMENT_REFUND_STATUS,
  type PaymentRefundStatus,
} from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { SERVICE_FAILURE_CODE } from '@/common/constants/service-failure-codes.constants';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { payments } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { PAYMENT_EVENT } from '@/modules/payments/constants/payments.constants';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import { placeOrders, setOrderStatus } from '@test/support/orders';
import {
  buildGatewayRefund,
  createGatewayMock,
  insertPayment,
  PAYMENT_REF,
  postWebhook,
  readPaymentStatus,
  resetGatewayMock,
  WEBHOOK_SIGNATURE,
} from '@test/support/payments';
import { resetServiceArea } from '@test/support/pricing';
import { waitForFailures } from '@test/support/service-failures';

const evt = (status: PaymentRefundStatus, at: Date, extra: Record<string, unknown> = {}) => ({
  type: PAYMENT_EVENT.REFUND,
  eventType: status === 'failed' ? 'refund.failed' : 'refund.updated',
  eventCreatedAt: at,
  refund: buildGatewayRefund({ refundId: 're_rev_1', status, ...extra }),
});

describe('Delayed refund failure lifecycle (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let orderId: number;
  const getRoute = jest.fn();
  const gateway = createGatewayMock();

  beforeAll(async () => {
    app = await createTestApp([
      { token: OsrmService, useValue: { getRoute } },
      { token: PaymentGateway, useValue: gateway },
    ]);
    db = app.get<Database>(DRIZZLE);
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

  it('should revert succeeded refund to paid failed on delayed refund.failed webhook and block stale succeeded', async () => {
    await setOrderStatus(db, orderId, ORDER_STATUS.CANCELLED);
    const pid = await insertPayment(db, orderId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: PAYMENT_REF,
    });
    const [t0, t1, t2] = [new Date(1e12), new Date(1e12 + 60_000), new Date(1e12 + 120_000)];
    const fail = buildGatewayRefund({
      refundId: 're_rev_1',
      status: PAYMENT_REFUND_STATUS.FAILED,
      failureReason: 'declined',
    });

    gateway.parseWebhook
      .mockReturnValueOnce(evt(PAYMENT_REFUND_STATUS.PENDING, t0))
      .mockReturnValueOnce(evt(PAYMENT_REFUND_STATUS.SUCCEEDED, t1))
      .mockReturnValueOnce(evt(PAYMENT_REFUND_STATUS.FAILED, t2, { failureReason: 'declined' }))
      .mockReturnValueOnce(evt(PAYMENT_REFUND_STATUS.SUCCEEDED, t1));
    await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);
    await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);
    expect(await readPaymentStatus(db, pid)).toBe(PAYMENT_STATUS.REFUNDED);

    gateway.getRefund.mockResolvedValueOnce(fail).mockResolvedValueOnce(fail);
    await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);
    await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);

    const [row] = await db.select().from(payments).where(eq(payments.paymentId, pid));
    expect(row).toMatchObject({
      status: PAYMENT_STATUS.PAID,
      refundedAt: null,
      refundStatus: PAYMENT_REFUND_STATUS.FAILED,
      refundRequiresReview: true,
    });
    const failures = await waitForFailures(db, 1);
    expect(failures.some((f) => f.code === SERVICE_FAILURE_CODE.stripe.REFUND_FAILED)).toBe(true);
  });
});
