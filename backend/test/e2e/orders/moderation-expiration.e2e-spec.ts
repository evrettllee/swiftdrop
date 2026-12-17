import { HttpStatus, ServiceUnavailableException } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  MODERATION_DEADLINE_MS,
  MODERATION_EXPIRATION_REASON,
} from '@/common/constants/orders.constants';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { ORDERS_ROUTES } from '@/modules/orders/constants/orders.constants';
import { PaidOrderExpirationService } from '@/modules/orders/services/paid-order-expiration.service';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { PaymentReconciliationService } from '@/modules/payments/services/payment-reconciliation.service';
import { createTestApp } from '@test/support/app';
import { COOKIE_HEADER, registerUser } from '@test/support/auth';
import { markPaidConfirmedOrder, markPaidUnconfirmedOrder } from '@test/support/expiration';
import { getApi } from '@test/support/http';
import { postConfirm } from '@test/support/manager-assignment';
import { listDbUserNotifications } from '@test/support/notifications';
import { type Cookies, placeOrders, readOrderStatus } from '@test/support/orders';
import { createGatewayMock, readPaymentStatus, resetGatewayMock } from '@test/support/payments';
import { resetServiceArea } from '@test/support/pricing';
import { createRoleSession } from '@test/support/profile';

describe('Moderation expiration lifecycle (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let expiration: PaidOrderExpirationService;
  let clientCookies: Cookies;
  let clientUserId: number;
  let managerCookies: string;
  let managerUserId: number;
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
    const reg = await registerUser(app);
    clientCookies = reg.cookies;
    clientUserId = reg.body.user.userId;
    ({ cookies: managerCookies, userId: managerUserId } = await createRoleSession(
      app,
      db,
      ROLE.MANAGER,
      '1',
    ));
  });

  afterAll(async () => app.close());

  it('should expire overdue awaiting_confirmation at 5m, notify roles, keep confirmed untouched, and recover refund', async () => {
    const [expiredOrderId, confirmedOrderId] = await placeOrders(app, clientCookies, 2);
    const overdueAt = new Date(Date.now() - MODERATION_DEADLINE_MS - 5_000);
    const expiredPaymentId = await markPaidUnconfirmedOrder(db, expiredOrderId, overdueAt);
    await markPaidConfirmedOrder(db, confirmedOrderId, overdueAt);
    gateway.refund.mockRejectedValueOnce(new ServiceUnavailableException('stripe outage'));

    await expect(expiration.expireEligible()).resolves.toBe(1);
    expect(await readOrderStatus(db, expiredOrderId)).toBe(ORDER_STATUS.CANCELLED);
    expect(await readOrderStatus(db, confirmedOrderId)).toBe(ORDER_STATUS.CONFIRMED);
    expect(await readPaymentStatus(db, expiredPaymentId)).toBe(PAYMENT_STATUS.PAID);

    await postConfirm(app, managerCookies, expiredOrderId).expect(HttpStatus.CONFLICT);
    const details = await getApi(app, `${ORDERS_ROUTES.BASE}/${expiredOrderId}`)
      .set(COOKIE_HEADER, clientCookies)
      .expect(HttpStatus.OK);
    expect(details.body.cancelReason).toBe(MODERATION_EXPIRATION_REASON);

    await app.get(PaymentReconciliationService).reconcileCancelledOrders();
    expect(await readPaymentStatus(db, expiredPaymentId)).toBe(PAYMENT_STATUS.REFUNDED);

    const clientCancelled = (await listDbUserNotifications(db, clientUserId)).find(
      (n) => n.eventType === NOTIFICATION_EVENT_TYPE.ORDER_CANCELLED,
    );
    const managerCancelled = (await listDbUserNotifications(db, managerUserId)).find(
      (n) =>
        n.category === NOTIFICATION_CATEGORY.OPERATIONS &&
        n.eventType === NOTIFICATION_EVENT_TYPE.ORDER_CANCELLED,
    );
    expect(clientCancelled?.body).toContain('подтверждения');
    expect(managerCancelled?.body).toContain('подтверждения');
  });
});
