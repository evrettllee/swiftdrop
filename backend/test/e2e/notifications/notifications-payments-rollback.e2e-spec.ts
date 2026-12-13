import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { transitionOrderStatus } from '@/common/database/order-status-transition';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orders } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { UnpaidOrdersService } from '@/modules/orders/services/unpaid-orders.service';
import { PAYMENT_CURRENCY, PAYMENT_EVENT } from '@/modules/payments/constants/payments.constants';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { PaymentRefundService } from '@/modules/payments/services/payment-refund.service';
import { OrderTransactionsService } from '@/modules/tracking/services/order-transactions.service';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import { MINSK_PICKUP, ROUTE } from '@test/support/fixtures';
import { listDbUserNotifications } from '@test/support/notifications';
import { placeOrders } from '@test/support/orders';
import {
  CHECKOUT_SESSION,
  createGatewayMock,
  insertPayment,
  PAYMENT_REF,
  postWebhook,
  resetGatewayMock,
  VALID_ORDER_AMOUNT_MINOR,
  WEBHOOK_SIGNATURE,
} from '@test/support/payments';
import { resetServiceArea } from '@test/support/pricing';

const PAST_CREATED_MS = 2 * 60 * 60 * 1000;

describe('Payment settlement, refund, unpaid expiry, and rollback notifications (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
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
    getRoute.mockResolvedValue({ ...ROUTE, points: [MINSK_PICKUP, MINSK_PICKUP] });
  });

  afterAll(async () => {
    await app.close();
  });

  it('should persist payment settlement, idempotent webhook retry, refund, unpaid expiry, and rollback safety', async () => {
    const client = await registerUser(app);
    const [orderId, expiredOrderId] = await placeOrders(app, client.cookies, 2);
    const paymentId = await insertPayment(db, orderId, {
      checkoutSessionId: CHECKOUT_SESSION.sessionId,
    });

    gateway.parseWebhook.mockReturnValue({
      type: PAYMENT_EVENT.PAID,
      orderId,
      sessionId: CHECKOUT_SESSION.sessionId,
      paymentRef: PAYMENT_REF,
      amountMinor: VALID_ORDER_AMOUNT_MINOR,
      currency: PAYMENT_CURRENCY,
    });

    await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);
    await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);
    await app.get(PaymentRefundService).refundPayment(paymentId);

    await db
      .update(orders)
      .set({ createdAt: new Date(Date.now() - PAST_CREATED_MS) })
      .where(eq(orders.orderId, expiredOrderId));
    await app.get(UnpaidOrdersService).cancelExpired();

    await expect(
      app.get(OrderTransactionsService).run(async (orderTx) => {
        await transitionOrderStatus(orderTx, {
          orderId: expiredOrderId,
          from: ORDER_STATUS.CANCELLED,
          to: ORDER_STATUS.DELIVERED,
          changedBy: null,
        });
        throw new Error('forced rollback');
      }),
    ).rejects.toThrow('forced rollback');

    const rows = await listDbUserNotifications(db, client.body.user.userId);
    const eventTypes = rows.map((row) => row.eventType);
    expect(
      eventTypes.filter((type) => type === NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED),
    ).toHaveLength(1);
    expect(
      eventTypes.filter((type) => type === NOTIFICATION_EVENT_TYPE.PAYMENT_SUCCEEDED),
    ).toHaveLength(1);
    expect(
      eventTypes.filter((type) => type === NOTIFICATION_EVENT_TYPE.PAYMENT_REFUNDED),
    ).toHaveLength(1);
    expect(
      eventTypes.filter((type) => type === NOTIFICATION_EVENT_TYPE.ORDER_CANCELLED),
    ).toHaveLength(1);
    expect(eventTypes).not.toContain(NOTIFICATION_EVENT_TYPE.ORDER_DELIVERED);
  });
});
