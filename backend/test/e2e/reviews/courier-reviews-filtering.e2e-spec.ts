import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { createTestApp } from '@test/support/app';
import { addCourierSession } from '@test/support/assignment';
import { registerUser } from '@test/support/auth';
import { assignOrder, CAR, COURIER_ACCOUNT } from '@test/support/couriers';
import { MINSK_PICKUP } from '@test/support/fixtures';
import { getOrders, type Cookies, placeOrders } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';
import { deliverOrderAsCourier, getCourierReviews, submitReview } from '@test/support/reviews';

describe('Courier reviews distribution, filtering, sorting and order unrated filter (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let client: Cookies;
  let courier: { courierProfileId: number; cookies: string };
  let orderIds: number[];
  const getRoute = jest.fn();

  beforeAll(async () => {
    app = await createTestApp([{ token: OsrmService, useValue: { getRoute } }]);
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    ({ cookies: client } = await registerUser(app));
    orderIds = await placeOrders(app, client, 4);
    courier = await addCourierSession(app, db, COURIER_ACCOUNT, CAR, MINSK_PICKUP);
    await deliverOrderAsCourier(app, db, courier.courierProfileId, courier.cookies, orderIds[0]);
    await deliverOrderAsCourier(app, db, courier.courierProfileId, courier.cookies, orderIds[1]);
    await deliverOrderAsCourier(app, db, courier.courierProfileId, courier.cookies, orderIds[2]);
    await assignOrder(db, orderIds[3], courier.courierProfileId, ORDER_STATUS.DELIVERED);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should compute 1..5 distribution, filter by rating, and sort deterministically with cursor', async () => {
    await submitReview(app, client, orderIds[0], { rating: 2, comment: 'Опоздал' }).expect(
      HttpStatus.CREATED,
    );
    await submitReview(app, client, orderIds[1], { rating: 5, comment: 'Отлично' }).expect(
      HttpStatus.CREATED,
    );
    await submitReview(app, client, orderIds[2], { rating: 5, comment: 'Супер' }).expect(
      HttpStatus.CREATED,
    );

    const unfiltered = await getCourierReviews(app, courier.cookies).expect(HttpStatus.OK);
    expect(unfiltered.body.summary).toEqual({ ratingAverage: 4, ratingCount: 3 });
    expect(unfiltered.body.distribution).toEqual({ '5': 2, '4': 0, '3': 0, '2': 1, '1': 0 });

    const onlyFivePage1 = await getCourierReviews(app, courier.cookies, {
      rating: 5,
      limit: 1,
    }).expect(HttpStatus.OK);
    expect(onlyFivePage1.body.total).toBe(2);
    expect(onlyFivePage1.body.items).toHaveLength(1);
    expect(onlyFivePage1.body.items[0].orderId).toBe(orderIds[2]);
    expect(onlyFivePage1.body.distribution).toEqual({ '5': 2, '4': 0, '3': 0, '2': 1, '1': 0 });

    const onlyFivePage2 = await getCourierReviews(app, courier.cookies, {
      rating: 5,
      limit: 1,
      cursor: onlyFivePage1.body.nextCursor,
    }).expect(HttpStatus.OK);
    expect(onlyFivePage2.body.items[0].orderId).toBe(orderIds[1]);
    expect(onlyFivePage2.body.nextCursor).toBeNull();

    const lowestFirst = await getCourierReviews(app, courier.cookies, {
      sort: 'rating:asc',
    }).expect(HttpStatus.OK);
    expect(lowestFirst.body.items.map((item: { rating: number }) => item.rating)).toEqual([
      2, 5, 5,
    ]);
  });

  it('should expose hasReview on client order list and filter unrated completed orders', async () => {
    await submitReview(app, client, orderIds[0], { rating: 5 }).expect(HttpStatus.CREATED);

    const allOrders = await getOrders(app, client).expect(HttpStatus.OK);
    const byId = new Map(
      allOrders.body.items.map((item: { orderId: number; hasReview: boolean }) => [
        item.orderId,
        item.hasReview,
      ]),
    );
    expect(byId.get(orderIds[0])).toBe(true);
    expect(byId.get(orderIds[1])).toBe(false);

    const unrated = await getOrders(app, client, { unrated: 'true' }).expect(HttpStatus.OK);
    expect(unrated.body.items.map((item: { orderId: number }) => item.orderId)).toEqual([
      orderIds[3],
      orderIds[2],
      orderIds[1],
    ]);
    expect(unrated.body.total).toBe(3);

    await getOrders(app, client, { unrated: 'invalid' }).expect(HttpStatus.BAD_REQUEST);
    await getCourierReviews(app, courier.cookies, { rating: 9 }).expect(HttpStatus.BAD_REQUEST);
  });
});
