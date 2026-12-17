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
import { PaymentRefundSyncService } from '@/modules/payments/services/payment-refund-sync.service';
import { PaymentRefundTrackingService } from '@/modules/payments/services/payment-refund-tracking.service';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import { listDbUserNotifications } from '@test/support/notifications';
import { type Cookies, placeOrders, readOrderStatus, setOrderStatus } from '@test/support/orders';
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

describe('Active order external refunds and reviewed guards (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let sync: PaymentRefundSyncService;
  let tracking: PaymentRefundTrackingService;
  let clientId: number;
  let cookies: Cookies;
  let orderId: number;
  const getRoute = jest.fn();
  const gateway = createGatewayMock();

  beforeAll(async () => {
    app = await createTestApp([
      { token: OsrmService, useValue: { getRoute } },
      { token: PaymentGateway, useValue: gateway },
    ]);
    db = app.get<Database>(DRIZZLE);
    sync = app.get(PaymentRefundSyncService);
    tracking = app.get(PaymentRefundTrackingService);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    resetGatewayMock(gateway);
    const registered = await registerUser(app);
    clientId = registered.body.user.userId;
    cookies = registered.cookies;
    [orderId] = await placeOrders(app, cookies, 1);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should notify client on sole external refund cancellation, respect pending duplicates, and guard stale overwrites', async () => {
    await setOrderStatus(db, orderId, ORDER_STATUS.CONFIRMED);
    const p1 = await insertPayment(db, orderId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_sole_1',
    });
    await insertPayment(db, orderId, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_dup_p',
      stripeRefundId: 're_dup_p',
      refundStatus: PAYMENT_REFUND_STATUS.PENDING,
    });
    gateway.parseWebhook.mockReturnValueOnce({
      type: PAYMENT_EVENT.REFUND,
      eventType: 'refund.updated',
      eventCreatedAt: new Date(),
      refund: buildGatewayRefund({ refundId: 're_sole_1', paymentRef: 'pi_sole_1' }),
    });
    await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);

    expect(await readOrderStatus(db, orderId)).toBe(ORDER_STATUS.CANCELLED);
    expect(await readPaymentStatus(db, p1)).toBe(PAYMENT_STATUS.REFUNDED);
    const notifications = await listDbUserNotifications(db, clientId);
    expect(
      notifications.some((n) => n.eventType === NOTIFICATION_EVENT_TYPE.PAYMENT_REFUNDED),
    ).toBe(true);

    const [o2] = await placeOrders(app, cookies, 1);
    await setOrderStatus(db, o2, ORDER_STATUS.CANCELLED);
    const rid = await insertPayment(db, o2, {
      status: PAYMENT_STATUS.PAID,
      stripePaymentId: 'pi_rev',
      refundStatus: PAYMENT_REFUND_STATUS.FAILED,
      refundRequiresReview: true,
    });
    await tracking.recordTransientFailure(rid);
    await expect(
      sync.applyValidatedRefund(
        rid,
        buildGatewayRefund({
          refundId: 're_stale',
          paymentRef: 'pi_rev',
          status: PAYMENT_REFUND_STATUS.PENDING,
        }),
      ),
    ).resolves.toBe('failed');
    const [reviewed] = await db.select().from(payments).where(eq(payments.paymentId, rid));
    expect(reviewed).toMatchObject({
      refundRequiresReview: true,
      refundAttemptCount: 0,
      refundNextRetryAt: null,
    });
  });
});
