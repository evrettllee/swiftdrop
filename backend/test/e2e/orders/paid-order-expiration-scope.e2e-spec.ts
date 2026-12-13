import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { PAID_ORDER_EXPIRATION_REASON } from '@/common/constants/orders.constants';
import { MS_PER_DAY, MS_PER_MINUTE } from '@/common/constants/time.constants';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orders, orderStatusHistory } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { UNPAID_ORDER_TTL_MS } from '@/modules/orders/constants/orders.constants';
import { PaidOrderExpirationService } from '@/modules/orders/services/paid-order-expiration.service';
import { UnpaidOrdersService } from '@/modules/orders/services/unpaid-orders.service';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { createTestApp } from '@test/support/app';
import { addCourierSession } from '@test/support/assignment';
import { registerUser } from '@test/support/auth';
import { assignOrder, CAR, COURIER_ACCOUNT } from '@test/support/couriers';
import { markPaidConfirmedOrder } from '@test/support/expiration';
import { MINSK_PICKUP } from '@test/support/fixtures';
import { type Cookies, placeOrders, readOrderStatus, setOrderStatus } from '@test/support/orders';
import { createGatewayMock, readPaymentStatus, resetGatewayMock } from '@test/support/payments';
import { resetServiceArea } from '@test/support/pricing';

describe('Paid order expiration status scope and rollout (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let expiration: PaidOrderExpirationService;
  let clientCookies: Cookies;
  let courierId: number;
  const getRoute = jest.fn();
  const gateway = createGatewayMock();

  beforeAll(async () => {
    app = await createTestApp([
      { token: OsrmService, useValue: { getRoute } },
      { token: PaymentGateway, useValue: gateway },
    ]);
    db = app.get<Database>(DRIZZLE);
    expiration = app.get(PaidOrderExpirationService);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    resetGatewayMock(gateway);
    ({ cookies: clientCookies } = await registerUser(app));
    courierId = (await addCourierSession(app, db, COURIER_ACCOUNT, CAR, MINSK_PICKUP))
      .courierProfileId;
  });

  afterAll(async () => {
    await app.close();
  });

  it('should expire multi-day overdue unassigned paid orders and ignore active, finished and unpaid orders', async () => {
    const overduePaidAt = new Date(Date.now() - 3 * MS_PER_DAY);
    const [legacyOrder, assigned, pickedUp, inTransit, delivered, rejected, cancelled, unpaid] =
      await placeOrders(app, clientCookies, 8);
    const legacyPaymentId = await markPaidConfirmedOrder(db, legacyOrder, overduePaidAt);
    await setOrderStatus(db, legacyOrder, ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT);

    await markPaidConfirmedOrder(db, assigned, overduePaidAt);
    await assignOrder(db, assigned, courierId, ORDER_STATUS.COURIER_ASSIGNED);
    await markPaidConfirmedOrder(db, pickedUp, overduePaidAt);
    await setOrderStatus(db, pickedUp, ORDER_STATUS.PICKED_UP);
    await markPaidConfirmedOrder(db, inTransit, overduePaidAt);
    await setOrderStatus(db, inTransit, ORDER_STATUS.IN_TRANSIT);
    await markPaidConfirmedOrder(db, delivered, overduePaidAt);
    await setOrderStatus(db, delivered, ORDER_STATUS.DELIVERED);
    await markPaidConfirmedOrder(db, rejected, overduePaidAt);
    await setOrderStatus(db, rejected, ORDER_STATUS.REJECTED);
    await markPaidConfirmedOrder(db, cancelled, overduePaidAt);
    await setOrderStatus(db, cancelled, ORDER_STATUS.CANCELLED);
    await db
      .update(orders)
      .set({ createdAt: new Date(Date.now() - UNPAID_ORDER_TTL_MS - MS_PER_MINUTE) })
      .where(eq(orders.orderId, unpaid));

    await expect(expiration.expireEligible()).resolves.toBe(1);
    expect(await readOrderStatus(db, legacyOrder)).toBe(ORDER_STATUS.CANCELLED);
    expect(await readPaymentStatus(db, legacyPaymentId)).toBe(PAYMENT_STATUS.REFUNDED);
    expect(await readOrderStatus(db, assigned)).toBe(ORDER_STATUS.COURIER_ASSIGNED);
    expect(await readOrderStatus(db, pickedUp)).toBe(ORDER_STATUS.PICKED_UP);
    expect(await readOrderStatus(db, inTransit)).toBe(ORDER_STATUS.IN_TRANSIT);
    expect(await readOrderStatus(db, delivered)).toBe(ORDER_STATUS.DELIVERED);
    expect(await readOrderStatus(db, rejected)).toBe(ORDER_STATUS.REJECTED);
    expect(await readOrderStatus(db, cancelled)).toBe(ORDER_STATUS.CANCELLED);
    expect(await readOrderStatus(db, unpaid)).toBe(ORDER_STATUS.PENDING);

    await expect(app.get(UnpaidOrdersService).cancelExpired()).resolves.toBe(1);
    expect(await readOrderStatus(db, unpaid)).toBe(ORDER_STATUS.CANCELLED);
    const history = await db
      .select({ changedBy: orderStatusHistory.changedBy, comment: orderStatusHistory.comment })
      .from(orderStatusHistory)
      .where(eq(orderStatusHistory.orderId, legacyOrder));
    expect(history).toContainEqual({ changedBy: null, comment: PAID_ORDER_EXPIRATION_REASON });
  });
});
