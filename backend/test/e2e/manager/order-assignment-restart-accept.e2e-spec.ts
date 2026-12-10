import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { asc, eq } from 'drizzle-orm';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orderOffers, orders } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import {
  COURIER_OFFERS_ROUTES,
  OFFER_ID_ROUTE_PARAM,
} from '@/modules/assignment/constants/assignment.constants';
import { COURIER_ORDERS_ROUTES } from '@/modules/deliveries/constants/deliveries.constants';
import { ORDER_ID_ROUTE_PARAM } from '@/modules/orders/constants/orders.constants';
import { createTestApp } from '@test/support/app';
import { addCourierSession, insertOffer } from '@test/support/assignment';
import { COOKIE_HEADER, registerUser } from '@test/support/auth';
import { CAR, COURIER_ACCOUNT, SECOND_COURIER_ACCOUNT } from '@test/support/couriers';
import { MINSK_DELIVERY, MINSK_PICKUP } from '@test/support/fixtures';
import { postApi } from '@test/support/http';
import { createManager, getManagerOrder } from '@test/support/manager';
import { postRestartAssignment } from '@test/support/manager-assignment';
import { placeOrders, setOrderStatus } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';

describe('Restart of assigned order and round-2 authorization (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let manager: string;
  let orderId: number;
  let courierOne: { courierProfileId: number; cookies: string };
  const getRoute = jest.fn();
  const isAvailable = jest.fn(() => true);

  function postAcceptOffer(offerId: number, cookies: string) {
    const path = `${COURIER_OFFERS_ROUTES.BASE}/${COURIER_OFFERS_ROUTES.ACCEPT.replace(
      OFFER_ID_ROUTE_PARAM,
      String(offerId),
    )}`;
    return postApi(app, path).set(COOKIE_HEADER, cookies);
  }

  function postPickup(cookies: string) {
    const path = `${COURIER_ORDERS_ROUTES.BASE}/${COURIER_ORDERS_ROUTES.PICKUP.replace(
      ORDER_ID_ROUTE_PARAM,
      String(orderId),
    )}`;
    return postApi(app, path).set(COOKIE_HEADER, cookies);
  }

  async function restartToSecondCourier() {
    await setOrderStatus(db, orderId, ORDER_STATUS.CONFIRMED);
    const roundOneOfferId = await insertOffer(db, orderId, courierOne.courierProfileId);
    await postAcceptOffer(roundOneOfferId, courierOne.cookies).expect(HttpStatus.OK);
    const courierTwo = await addCourierSession(app, db, SECOND_COURIER_ACCOUNT, CAR, MINSK_PICKUP);
    await postRestartAssignment(app, manager, orderId, {
      expectedCourierId: courierOne.courierProfileId,
    }).expect(HttpStatus.OK);
    const offers = await db
      .select({ offerId: orderOffers.offerId })
      .from(orderOffers)
      .where(eq(orderOffers.orderId, orderId))
      .orderBy(asc(orderOffers.offerId));
    return { courierTwo, roundTwoOfferId: offers[offers.length - 1].offerId };
  }

  beforeAll(async () => {
    app = await createTestApp([{ token: OsrmService, useValue: { getRoute, isAvailable } }]);
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    const { cookies } = await registerUser(app);
    [orderId] = await placeOrders(app, cookies, 1);
    courierOne = await addCourierSession(app, db, COURIER_ACCOUNT, CAR, MINSK_DELIVERY);
    manager = await createManager(app, db);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should reassign to a second courier after restart, preserve history, and restrict pickup', async () => {
    const { courierTwo, roundTwoOfferId } = await restartToSecondCourier();
    await postAcceptOffer(roundTwoOfferId, courierTwo.cookies).expect(HttpStatus.OK);

    const [order] = await db.select().from(orders).where(eq(orders.orderId, orderId));
    const offers = await db
      .select({
        courierId: orderOffers.courierId,
        status: orderOffers.status,
        round: orderOffers.round,
      })
      .from(orderOffers)
      .where(eq(orderOffers.orderId, orderId))
      .orderBy(asc(orderOffers.offerId));
    const details = await getManagerOrder(app, manager, orderId).expect(HttpStatus.OK);

    expect(order).toMatchObject({
      status: ORDER_STATUS.COURIER_ASSIGNED,
      courierId: courierTwo.courierProfileId,
      assignmentRound: 2,
    });
    expect(offers).toEqual([
      { courierId: courierOne.courierProfileId, status: 'accepted', round: 1 },
      { courierId: courierTwo.courierProfileId, status: 'accepted', round: 2 },
    ]);
    expect((details.body as { offers: unknown[] }).offers).toHaveLength(2);
    await postPickup(courierOne.cookies).expect(HttpStatus.NOT_FOUND);
    const picked = await postPickup(courierTwo.cookies).expect(HttpStatus.OK);
    expect(picked.body).toMatchObject({ orderId, status: ORDER_STATUS.PICKED_UP });
  });

  it('should prevent concurrent round-2 acceptances from creating multiple active assignments', async () => {
    const { courierTwo, roundTwoOfferId } = await restartToSecondCourier();

    const results = await Promise.all([
      postAcceptOffer(roundTwoOfferId, courierTwo.cookies),
      postAcceptOffer(roundTwoOfferId, courierTwo.cookies),
    ]);

    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      HttpStatus.OK,
      HttpStatus.CONFLICT,
    ]);
    const accepted = await db.select().from(orderOffers).where(eq(orderOffers.orderId, orderId));
    expect(accepted.filter((row) => row.status === 'accepted')).toHaveLength(2);
  });
});
