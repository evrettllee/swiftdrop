import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_REFUND_STATUS } from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { payments } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { PAYMENT_EVENT } from '@/modules/payments/constants/payments.constants';
import { PaymentReconciliationService } from '@/modules/payments/services/payment-reconciliation.service';
import { PaymentRefundService } from '@/modules/payments/services/payment-refund.service';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import { listDbUserNotifications } from '@test/support/notifications';
import { placeOrders, setOrderStatus } from '@test/support/orders';
import {
  buildGatewayRefund,
  createGatewayMock,
  insertPayment,
  PAYMENT_REF,
  postWebhook,
  resetGatewayMock,
  WEBHOOK_SIGNATURE,
} from '@test/support/payments';
import { resetServiceArea } from '@test/support/pricing';
import { waitForFailures } from '@test/support/service-failures';

describe('Refund lifecycle statuses (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let refunds: PaymentRefundService;
  let reconciliation: PaymentReconciliationService;
  let clientUserId: number;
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
    clientUserId = registered.body.user.userId;
    [orderId] = await placeOrders(app, registered.cookies, 1);
    await setOrderStatus(db, orderId, ORDER_STATUS.CANCELLED);
  });

  afterAll(async () => {
    await app.close();
  });

  const readPayment = async (paymentId: number) =>
    (await db.select().from(payments).where(eq(payments.paymentId, paymentId)))[0];

  it('should keep payment paid when pending and confirm once refund.updated succeeds', async () => {
    const paymentId = await insertPayment(db, orderId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: PAYMENT_REF,
    });
    gateway.refund.mockResolvedValueOnce(
      buildGatewayRefund({ refundId: 're_pend_1', status: PAYMENT_REFUND_STATUS.PENDING }),
    );

    await expect(refunds.refundPayment(paymentId)).resolves.toBe(false);
    expect(await readPayment(paymentId)).toMatchObject({
      status: PAYMENT_STATUS.PAID,
      refundedAt: null,
      stripeRefundId: 're_pend_1',
      refundStatus: PAYMENT_REFUND_STATUS.PENDING,
    });
    expect((await listDbUserNotifications(db, clientUserId)).map((n) => n.eventType)).not.toContain(
      NOTIFICATION_EVENT_TYPE.PAYMENT_REFUNDED,
    );

    gateway.parseWebhook.mockReturnValueOnce({
      type: PAYMENT_EVENT.REFUND,
      eventType: 'refund.updated',
      eventCreatedAt: new Date(),
      refund: buildGatewayRefund({
        refundId: 're_pend_1',
        status: PAYMENT_REFUND_STATUS.SUCCEEDED,
      }),
    });
    await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);

    expect(await readPayment(paymentId)).toMatchObject({
      status: PAYMENT_STATUS.REFUNDED,
      refundStatus: PAYMENT_REFUND_STATUS.SUCCEEDED,
    });
    expect(
      (await listDbUserNotifications(db, clientUserId)).filter(
        (n) => n.eventType === NOTIFICATION_EVENT_TYPE.PAYMENT_REFUNDED,
      ),
    ).toHaveLength(1);
  });

  it('should preserve requires_action and escalate delayed pending -> refund.failed', async () => {
    const paymentId = await insertPayment(db, orderId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: PAYMENT_REF,
    });
    gateway.refund.mockResolvedValueOnce(
      buildGatewayRefund({
        refundId: 're_act_1',
        status: PAYMENT_REFUND_STATUS.REQUIRES_ACTION,
        nextActionType: 'display_bank_transfer_instructions',
      }),
    );
    await expect(refunds.refundPayment(paymentId)).resolves.toBe(false);
    expect(await readPayment(paymentId)).toMatchObject({
      status: PAYMENT_STATUS.PAID,
      refundStatus: PAYMENT_REFUND_STATUS.REQUIRES_ACTION,
      refundRequiresReview: false,
    });

    gateway.parseWebhook.mockReturnValueOnce({
      type: PAYMENT_EVENT.REFUND,
      eventType: 'refund.failed',
      eventCreatedAt: new Date(),
      refund: buildGatewayRefund({
        refundId: 're_act_1',
        status: PAYMENT_REFUND_STATUS.FAILED,
        failureReason: 'expired_or_canceled_card',
      }),
    });
    await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);

    expect(await readPayment(paymentId)).toMatchObject({
      status: PAYMENT_STATUS.PAID,
      refundStatus: PAYMENT_REFUND_STATUS.FAILED,
      refundRequiresReview: true,
      refundFailureCode: 'expired_or_canceled_card',
      refundedAt: null,
    });
    expect(await reconciliation.reconcileCancelledOrders()).toMatchObject({ processedCount: 0 });
    expect((await waitForFailures(db, 1)).some((f) => f.code === 'refund_failed')).toBe(true);
  });
});
