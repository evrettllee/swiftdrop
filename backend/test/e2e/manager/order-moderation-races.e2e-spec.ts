import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq, sql } from 'drizzle-orm';
import { MODERATION_DEADLINE_MS } from '@/common/constants/orders.constants';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orderOffers, orders } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { AssignmentRoundService } from '@/modules/assignment/services/assignment-round.service';
import { PaidOrderExpirationService } from '@/modules/orders/services/paid-order-expiration.service';
import { PAYMENT_EVENT } from '@/modules/payments/constants/payments.constants';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { createTestApp } from '@test/support/app';
import { addCourierSession } from '@test/support/assignment';
import { registerUser } from '@test/support/auth';
import { CAR, COURIER_ACCOUNT } from '@test/support/couriers';
import { markPaidUnconfirmedOrder } from '@test/support/expiration';
import { MINSK_PICKUP, ROUTE } from '@test/support/fixtures';
import { postConfirm, postReject } from '@test/support/manager-assignment';
import { type Cookies, placeOrders, readOrderStatus } from '@test/support/orders';
import {
  buildGatewayRefund,
  createGatewayMock,
  PAYMENT_REF,
  postWebhook,
  readPaymentStatus,
  resetGatewayMock,
  WEBHOOK_SIGNATURE,
} from '@test/support/payments';
import { resetServiceArea } from '@test/support/pricing';
import { createRoleSession } from '@test/support/profile';

describe('Manager order moderation races and recovery (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let clientCookies: Cookies;
  let managerCookies: string;
  let adminCookies: string;
  const getRoute = jest.fn();
  const isAvailable = jest.fn(() => true);
  const gateway = createGatewayMock();

  beforeAll(async () => {
    app = await createTestApp([
      { token: OsrmService, useValue: { getRoute, isAvailable } },
      { token: PaymentGateway, useValue: gateway },
    ]);
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    resetGatewayMock(gateway);
    isAvailable.mockReturnValue(true);
    getRoute.mockResolvedValue({ ...ROUTE, points: [MINSK_PICKUP, MINSK_PICKUP] });
    ({ cookies: clientCookies } = await registerUser(app));
    ({ cookies: managerCookies } = await createRoleSession(app, db, ROLE.MANAGER, '1'));
    ({ cookies: adminCookies } = await createRoleSession(app, db, ROLE.ADMIN, '2'));
    await addCourierSession(app, db, COURIER_ACCOUNT, CAR, MINSK_PICKUP);
  });

  afterAll(async () => app.close());

  it('should refuse confirm and reject when lock wait crosses moderation deadline, and deny unauthorized roles', async () => {
    const [orderId] = await placeOrders(app, clientCookies, 1);
    await markPaidUnconfirmedOrder(
      db,
      orderId,
      new Date(Date.now() - MODERATION_DEADLINE_MS + 150),
    );

    await postConfirm(app, null, orderId).expect(HttpStatus.UNAUTHORIZED);
    await postConfirm(app, adminCookies, orderId).expect(HttpStatus.FORBIDDEN);
    await postReject(app, adminCookies, orderId, { reason: 'нет прав' }).expect(
      HttpStatus.FORBIDDEN,
    );

    const hold = db.transaction(async (tx) => {
      await tx.select().from(orders).where(eq(orders.orderId, orderId)).for('update');
      await tx.execute(sql`select pg_sleep(0.35)`);
    });
    const [, lateConfirm] = await Promise.all([hold, postConfirm(app, managerCookies, orderId)]);
    expect(lateConfirm.status).toBe(HttpStatus.CONFLICT);
    expect(lateConfirm.body).toMatchObject({ code: 'MODERATION_DEADLINE_EXPIRED' });
    await postReject(app, managerCookies, orderId, { reason: 'поздно' }).expect(
      HttpStatus.CONFLICT,
    );
  });

  it('should keep confirm vs moderation expiration mutually exclusive and recover dispatch after failure', async () => {
    const [oRace, oRecover] = await placeOrders(app, clientCookies, 2);
    const paidAt = new Date(Date.now() - MODERATION_DEADLINE_MS + 5_000);
    await markPaidUnconfirmedOrder(db, oRace, paidAt);

    const [expired, confirmed] = await Promise.all([
      app
        .get(PaidOrderExpirationService)
        .expireEligible(new Date(paidAt.getTime() + MODERATION_DEADLINE_MS)),
      postConfirm(app, managerCookies, oRace),
    ]);
    expect(expired + (confirmed.status === HttpStatus.OK ? 1 : 0)).toBe(1);

    await markPaidUnconfirmedOrder(db, oRecover, new Date());
    isAvailable.mockImplementationOnce(() => {
      throw new Error('osrm unavailable');
    });
    await postConfirm(app, managerCookies, oRecover).expect(HttpStatus.OK);
    expect(await readOrderStatus(db, oRecover)).toBe(ORDER_STATUS.CONFIRMED);
    expect(
      await db.select().from(orderOffers).where(eq(orderOffers.orderId, oRecover)),
    ).toHaveLength(0);

    await app.get(AssignmentRoundService).run();
    expect(
      await db.select().from(orderOffers).where(eq(orderOffers.orderId, oRecover)),
    ).toHaveLength(1);
    await postConfirm(app, managerCookies, oRecover).expect(HttpStatus.CONFLICT);
  });

  it('should cancel awaiting_confirmation on external full refund webhook and leave rejected untouched', async () => {
    const [oMod, oRej] = await placeOrders(app, clientCookies, 2);
    const pMod = await markPaidUnconfirmedOrder(db, oMod, new Date());
    await markPaidUnconfirmedOrder(db, oRej, new Date());
    await postReject(app, managerCookies, oRej, { reason: 'неподходящий груз' }).expect(
      HttpStatus.OK,
    );

    gateway.parseWebhook.mockReturnValueOnce({
      type: PAYMENT_EVENT.REFUND,
      eventType: 'refund.updated',
      eventCreatedAt: new Date(),
      refund: buildGatewayRefund({ refundId: 're_mod', paymentRef: `${PAYMENT_REF}_${oMod}` }),
    });
    await postWebhook(app, WEBHOOK_SIGNATURE).expect(HttpStatus.OK);
    expect(await readPaymentStatus(db, pMod)).toBe(PAYMENT_STATUS.REFUNDED);
    expect(await readOrderStatus(db, oMod)).toBe(ORDER_STATUS.CANCELLED);
    expect(await readOrderStatus(db, oRej)).toBe(ORDER_STATUS.REJECTED);
  });
});
