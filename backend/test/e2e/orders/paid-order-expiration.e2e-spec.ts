import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import {
  AUTO_SEARCH_TIMEOUT_MS,
  MANUAL_ASSIGNMENT_DEADLINE_MS,
} from '@/common/constants/orders.constants';
import { MS_PER_MINUTE } from '@/common/constants/time.constants';
import { ORDER_OFFER_STATUS } from '@/common/enums/order-offer-status.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orderOffers, orders } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { MAX_OFFERS_PER_ORDER } from '@/modules/assignment/constants/assignment.constants';
import { AssignmentRoundService } from '@/modules/assignment/services/assignment-round.service';
import { OrderDispatchService } from '@/modules/assignment/services/order-dispatch.service';
import { PaidOrderExpirationService } from '@/modules/orders/services/paid-order-expiration.service';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import { createTestApp } from '@test/support/app';
import { addCourierSession, insertBareCouriers, insertOffer } from '@test/support/assignment';
import { registerUser } from '@test/support/auth';
import { assignOrder, CAR, COURIER_ACCOUNT } from '@test/support/couriers';
import { markPaidConfirmedOrder } from '@test/support/expiration';
import { MINSK_PICKUP } from '@test/support/fixtures';
import { postAssign, postRestartAssignment } from '@test/support/manager-assignment';
import { type Cookies, placeOrders, readOrderStatus, setOrderStatus } from '@test/support/orders';
import { createGatewayMock, readPaymentStatus, resetGatewayMock } from '@test/support/payments';
import { resetServiceArea } from '@test/support/pricing';
import { createRoleSession } from '@test/support/profile';

const SECOND_MS = 1000;

describe('Paid unassigned order expiration lifecycle (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let rounds: AssignmentRoundService;
  let expiration: PaidOrderExpirationService;
  let clientCookies: Cookies;
  let managerCookies: string;
  let courier: { courierProfileId: number; cookies: string };
  let orderId: number;
  const getRoute = jest.fn();
  const isAvailable = jest.fn(() => true);
  const gateway = createGatewayMock();

  beforeAll(async () => {
    app = await createTestApp([
      { token: OsrmService, useValue: { getRoute, isAvailable } },
      { token: PaymentGateway, useValue: gateway },
    ]);
    db = app.get<Database>(DRIZZLE);
    rounds = app.get(AssignmentRoundService);
    expiration = app.get(PaidOrderExpirationService);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    resetGatewayMock(gateway);
    isAvailable.mockReturnValue(true);
    ({ cookies: clientCookies } = await registerUser(app));
    ({ cookies: managerCookies } = await createRoleSession(app, db, ROLE.MANAGER, '1'));
    courier = await addCourierSession(app, db, COURIER_ACCOUNT, CAR, MINSK_PICKUP);
    [orderId] = await placeOrders(app, clientCookies, 1);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should enforce 10m auto search and 20m manual deadline from paidAt', async () => {
    const paidAt = new Date(Date.now() - (AUTO_SEARCH_TIMEOUT_MS - 5 * SECOND_MS));
    await markPaidConfirmedOrder(db, orderId, paidAt);

    await rounds.run();
    expect(await readOrderStatus(db, orderId)).toBe(ORDER_STATUS.CONFIRMED);
    expect(
      await db.select().from(orderOffers).where(eq(orderOffers.orderId, orderId)),
    ).toHaveLength(1);

    await db
      .update(orderOffers)
      .set({ status: ORDER_OFFER_STATUS.DECLINED })
      .where(eq(orderOffers.orderId, orderId));
    await rounds.run(new Date(paidAt.getTime() + AUTO_SEARCH_TIMEOUT_MS));
    expect(await readOrderStatus(db, orderId)).toBe(ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT);
    expect(
      await expiration.expireEligible(
        new Date(paidAt.getTime() + MANUAL_ASSIGNMENT_DEADLINE_MS - 5 * SECOND_MS),
      ),
    ).toBe(0);

    const [validManualOrder, lateManualOrder] = await placeOrders(app, clientCookies, 2);
    await markPaidConfirmedOrder(
      db,
      validManualOrder,
      new Date(Date.now() - MANUAL_ASSIGNMENT_DEADLINE_MS + 5 * SECOND_MS),
    );
    await postAssign(app, managerCookies, validManualOrder, courier.courierProfileId).expect(
      HttpStatus.OK,
    );

    await markPaidConfirmedOrder(
      db,
      lateManualOrder,
      new Date(Date.now() - MANUAL_ASSIGNMENT_DEADLINE_MS),
    );
    await setOrderStatus(db, lateManualOrder, ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT);
    await postAssign(app, managerCookies, lateManualOrder, courier.courierProfileId).expect(
      HttpStatus.CONFLICT,
    );
  });

  it('should keep paidAt deadline after 5 declined offers and manager restart', async () => {
    const paidAt = new Date(Date.now() - 4 * MS_PER_MINUTE);
    const paymentId = await markPaidConfirmedOrder(db, orderId, paidAt);
    for (const bareId of await insertBareCouriers(db, MAX_OFFERS_PER_ORDER)) {
      await insertOffer(db, orderId, bareId, { status: ORDER_OFFER_STATUS.DECLINED });
    }
    await app.get(OrderDispatchService).dispatch(orderId);
    expect(await readOrderStatus(db, orderId)).toBe(ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT);

    await postRestartAssignment(app, managerCookies, orderId, { expectedCourierId: null }).expect(
      HttpStatus.OK,
    );
    const [restarted] = await db.select().from(orders).where(eq(orders.orderId, orderId));
    expect(restarted.paidAt).toEqual(paidAt);

    await expect(
      expiration.expireEligible(new Date(paidAt.getTime() + MANUAL_ASSIGNMENT_DEADLINE_MS)),
    ).resolves.toBe(1);
    expect(await readOrderStatus(db, orderId)).toBe(ORDER_STATUS.CANCELLED);
    expect(await readPaymentStatus(db, paymentId)).toBe(PAYMENT_STATUS.REFUNDED);
    expect(gateway.refund).toHaveBeenCalledTimes(1);
  });

  it('should reject late restart without removing an assigned courier and expire even if OSRM is down', async () => {
    const expiredPaidAt = new Date(Date.now() - MANUAL_ASSIGNMENT_DEADLINE_MS - MS_PER_MINUTE);
    await markPaidConfirmedOrder(db, orderId, expiredPaidAt);
    await assignOrder(db, orderId, courier.courierProfileId, ORDER_STATUS.COURIER_ASSIGNED);

    const response = await postRestartAssignment(app, managerCookies, orderId, {
      expectedCourierId: courier.courierProfileId,
    }).expect(HttpStatus.CONFLICT);
    expect(response.body).toMatchObject({ code: 'ORDER_NOT_RESTARTABLE' });
    expect(await readOrderStatus(db, orderId)).toBe(ORDER_STATUS.COURIER_ASSIGNED);

    isAvailable.mockReturnValue(false);
    const [secondOrder] = await placeOrders(app, clientCookies, 1);
    const paidAt = new Date();
    const paymentId = await markPaidConfirmedOrder(db, secondOrder, paidAt);

    await rounds.run(new Date(paidAt.getTime() + AUTO_SEARCH_TIMEOUT_MS));
    expect(await readOrderStatus(db, secondOrder)).toBe(ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT);
    await expect(
      expiration.expireEligible(new Date(paidAt.getTime() + MANUAL_ASSIGNMENT_DEADLINE_MS)),
    ).resolves.toBe(1);
    expect(await readOrderStatus(db, secondOrder)).toBe(ORDER_STATUS.CANCELLED);
    expect(await readPaymentStatus(db, paymentId)).toBe(PAYMENT_STATUS.REFUNDED);
  });
});
