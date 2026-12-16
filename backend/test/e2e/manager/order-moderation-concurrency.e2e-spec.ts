import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orderOffers, orderStatusHistory } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { createTestApp } from '@test/support/app';
import { addCourierSession } from '@test/support/assignment';
import { registerUser } from '@test/support/auth';
import { CAR, COURIER_ACCOUNT } from '@test/support/couriers';
import { markPaidUnconfirmedOrder } from '@test/support/expiration';
import { MINSK_PICKUP, ROUTE } from '@test/support/fixtures';
import { postConfirm, postReject } from '@test/support/manager-assignment';
import { cancelOrder, type Cookies, placeOrders, readOrderStatus } from '@test/support/orders';
import { createGatewayMock, readPaymentStatus, resetGatewayMock } from '@test/support/payments';
import { resetServiceArea } from '@test/support/pricing';
import { createRoleSession } from '@test/support/profile';

describe('Manager order moderation concurrency (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let clientCookies: Cookies;
  let managerCookies: string;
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
    ({ cookies: clientCookies } = await registerUser(app));
    ({ cookies: managerCookies } = await createRoleSession(app, db, ROLE.MANAGER, '1'));
    await addCourierSession(app, db, COURIER_ACCOUNT, CAR, MINSK_PICKUP);
  });

  afterAll(async () => app.close());

  it('should make concurrent confirm+confirm and reject+reject mutually exclusive without duplicate side effects', async () => {
    const [oConfirm, oReject] = await placeOrders(app, clientCookies, 2);
    await markPaidUnconfirmedOrder(db, oConfirm, new Date());
    const pReject = await markPaidUnconfirmedOrder(db, oReject, new Date());

    const confirms = await Promise.all([
      postConfirm(app, managerCookies, oConfirm),
      postConfirm(app, managerCookies, oConfirm),
    ]);
    expect(confirms.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      HttpStatus.OK,
      HttpStatus.CONFLICT,
    ]);
    expect(
      await db.select().from(orderStatusHistory).where(eq(orderStatusHistory.orderId, oConfirm)),
    ).toHaveLength(3);

    const rejects = await Promise.all([
      postReject(app, managerCookies, oReject, { reason: 'причина 1' }),
      postReject(app, managerCookies, oReject, { reason: 'причина 2' }),
    ]);
    expect(rejects.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      HttpStatus.OK,
      HttpStatus.CONFLICT,
    ]);
    expect(gateway.refund).toHaveBeenCalledTimes(1);
    expect(await readPaymentStatus(db, pReject)).toBe(PAYMENT_STATUS.REFUNDED);
    expect(
      await db.select().from(orderStatusHistory).where(eq(orderStatusHistory.orderId, oReject)),
    ).toHaveLength(3);
  });

  it('should make concurrent confirm+reject mutually exclusive and preserve coherent state', async () => {
    const [orderId] = await placeOrders(app, clientCookies, 1);
    const paymentId = await markPaidUnconfirmedOrder(db, orderId, new Date());

    const [confirmRes, rejectRes] = await Promise.all([
      postConfirm(app, managerCookies, orderId),
      postReject(app, managerCookies, orderId, { reason: 'отмена' }),
    ]);
    const finalStatus = await readOrderStatus(db, orderId);

    if (confirmRes.status === HttpStatus.OK) {
      expect(rejectRes.status).toBe(HttpStatus.CONFLICT);
      expect(finalStatus).toBe(ORDER_STATUS.CONFIRMED);
      expect(gateway.refund).not.toHaveBeenCalled();
      expect(
        await db.select().from(orderOffers).where(eq(orderOffers.orderId, orderId)),
      ).toHaveLength(1);
    } else {
      expect(confirmRes.status).toBe(HttpStatus.CONFLICT);
      expect(rejectRes.status).toBe(HttpStatus.OK);
      expect(finalStatus).toBe(ORDER_STATUS.REJECTED);
      expect(await readPaymentStatus(db, paymentId)).toBe(PAYMENT_STATUS.REFUNDED);
      expect(
        await db.select().from(orderOffers).where(eq(orderOffers.orderId, orderId)),
      ).toHaveLength(0);
    }
  });

  it('should make client cancellation racing confirm or reject mutually exclusive', async () => {
    const [oCancelConfirm, oCancelReject] = await placeOrders(app, clientCookies, 2);
    const p1 = await markPaidUnconfirmedOrder(db, oCancelConfirm, new Date());
    const p2 = await markPaidUnconfirmedOrder(db, oCancelReject, new Date());

    const [cancel1, confirm1] = await Promise.all([
      cancelOrder(app, clientCookies, oCancelConfirm),
      postConfirm(app, managerCookies, oCancelConfirm),
    ]);
    expect([cancel1.status, confirm1.status].sort((a, b) => a - b)).toEqual([
      HttpStatus.OK,
      HttpStatus.CONFLICT,
    ]);
    if (cancel1.status === HttpStatus.OK) {
      expect(await readOrderStatus(db, oCancelConfirm)).toBe(ORDER_STATUS.CANCELLED);
      expect(await readPaymentStatus(db, p1)).toBe(PAYMENT_STATUS.REFUNDED);
    }

    const [cancel2, reject2] = await Promise.all([
      cancelOrder(app, clientCookies, oCancelReject),
      postReject(app, managerCookies, oCancelReject, { reason: 'отказ' }),
    ]);
    expect([cancel2.status, reject2.status].sort((a, b) => a - b)).toEqual([
      HttpStatus.OK,
      HttpStatus.CONFLICT,
    ]);
    expect(await readPaymentStatus(db, p2)).toBe(PAYMENT_STATUS.REFUNDED);
  });
});
