import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { APP_TIME_ZONE } from '@/common/constants/time.constants';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { MANAGER_ANALYTICS_ROUTES } from '@/modules/manager/constants/manager-analytics.constants';
import { createAdmin, findUserId, getAdminUser } from '@test/support/admin';
import { deleteAdminUser } from '@test/support/admin-access';
import { ANALYTICS_PERIOD_QUERY, getAnalytics } from '@test/support/analytics';
import { createTestApp } from '@test/support/app';
import { addCourierSession } from '@test/support/assignment';
import { registerUser } from '@test/support/auth';
import { assignOrder, CAR, COURIER_ACCOUNT, getCourierMe } from '@test/support/couriers';
import { getCouriersMap } from '@test/support/couriers-map';
import { MINSK_PICKUP } from '@test/support/fixtures';
import { createManager } from '@test/support/manager';
import { type Cookies, placeOrders, SECOND_CLIENT } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';
import {
  deliverOrderAsCourier,
  getClientOrderCourier,
  getCourierReviews,
  getCourierTodayStats,
  submitReview,
} from '@test/support/reviews';

describe('Courier rating aggregation and reviews list (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let client: Cookies;
  let manager: string;
  let admin: string;
  let courier: { courierProfileId: number; userId: number; cookies: string };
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
    const session = await addCourierSession(app, db, COURIER_ACCOUNT, CAR, MINSK_PICKUP);
    courier = { ...session, userId: await findUserId(db, COURIER_ACCOUNT.email) };
    manager = await createManager(app, db);
    admin = await createAdmin(app, db);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should return null rating and zero count across roles before any reviews', async () => {
    await assignOrder(db, orderIds[0], courier.courierProfileId, ORDER_STATUS.COURIER_ASSIGNED);

    const [me, stats, list, orderCourier, map, card] = await Promise.all([
      getCourierMe(app, courier.cookies).expect(HttpStatus.OK),
      getCourierTodayStats(app, courier.cookies).expect(HttpStatus.OK),
      getCourierReviews(app, courier.cookies).expect(HttpStatus.OK),
      getClientOrderCourier(app, client, orderIds[0]).expect(HttpStatus.OK),
      getCouriersMap(app, manager).expect(HttpStatus.OK),
      getAdminUser(app, admin, courier.userId).expect(HttpStatus.OK),
    ]);

    expect(me.body).toMatchObject({ ratingAverage: null, ratingCount: 0 });
    expect(stats.body).toMatchObject({ rating: null, ratingCount: 0 });
    expect(list.body).toEqual({
      items: [],
      nextCursor: null,
      total: 0,
      summary: { ratingAverage: null, ratingCount: 0 },
      distribution: { '5': 0, '4': 0, '3': 0, '2': 0, '1': 0 },
    });
    expect(orderCourier.body.courier).toMatchObject({ ratingAverage: null, ratingCount: 0 });
    expect(map.body.items[0]).toMatchObject({ ratingAverage: null, ratingCount: 0 });
    expect(card.body.courier).toMatchObject({ ratingAverage: null, ratingCount: 0 });
  });

  it('should compute one-decimal averages, paginate courier reviews and strip client PII', async () => {
    await deliverOrderAsCourier(app, db, courier.courierProfileId, courier.cookies, orderIds[0]);
    await deliverOrderAsCourier(app, db, courier.courierProfileId, courier.cookies, orderIds[1]);
    await deliverOrderAsCourier(app, db, courier.courierProfileId, courier.cookies, orderIds[2]);
    await assignOrder(db, orderIds[3], courier.courierProfileId, ORDER_STATUS.COURIER_ASSIGNED);
    await submitReview(app, client, orderIds[0], { rating: 5, comment: 'Первый' }).expect(201);
    await submitReview(app, client, orderIds[1], { rating: 5, comment: 'Второй' }).expect(201);
    await submitReview(app, client, orderIds[2], { rating: 4, comment: 'Третий' }).expect(201);

    const expected = { ratingAverage: 4.7, ratingCount: 3 };
    const today = new Date().toLocaleDateString('en-CA', { timeZone: APP_TIME_ZONE });
    const [me, stats, orderCourier, map, card, analytics] = await Promise.all([
      getCourierMe(app, courier.cookies).expect(HttpStatus.OK),
      getCourierTodayStats(app, courier.cookies).expect(HttpStatus.OK),
      getClientOrderCourier(app, client, orderIds[3]).expect(HttpStatus.OK),
      getCouriersMap(app, manager).expect(HttpStatus.OK),
      getAdminUser(app, admin, courier.userId).expect(HttpStatus.OK),
      getAnalytics(app, manager, MANAGER_ANALYTICS_ROUTES.COURIERS, {
        ...ANALYTICS_PERIOD_QUERY,
        from: today,
        to: today,
      }).expect(HttpStatus.OK),
    ]);

    expect(me.body).toMatchObject(expected);
    expect(stats.body).toMatchObject({ rating: 4.7, ratingCount: 3 });
    expect(orderCourier.body.courier).toMatchObject(expected);
    expect(map.body.items[0]).toMatchObject(expected);
    expect(card.body.courier).toMatchObject(expected);
    expect(analytics.body.items[0]).toMatchObject(expected);

    const page1 = await getCourierReviews(app, courier.cookies, { limit: 2 }).expect(HttpStatus.OK);
    expect(page1.body.summary).toEqual(expected);
    expect(page1.body.total).toBe(3);
    expect(page1.body.nextCursor).toEqual(expect.any(String));

    const page2 = await getCourierReviews(app, courier.cookies, {
      limit: 2,
      cursor: page1.body.nextCursor,
    }).expect(HttpStatus.OK);
    expect(page2.body.nextCursor).toBeNull();

    const all = [...page1.body.items, ...page2.body.items];
    expect(all.map((item: { orderId: number }) => item.orderId)).toEqual([
      orderIds[2],
      orderIds[1],
      orderIds[0],
    ]);
    for (const item of all) {
      expect(Object.keys(item).sort()).toEqual([
        'comment',
        'createdAt',
        'orderId',
        'rating',
        'reviewId',
      ]);
    }
  });

  it('should preserve courier ratings and reviews when the reviewing client is anonymized', async () => {
    const { cookies: secondClient } = await registerUser(app, SECOND_CLIENT);
    const secondClientId = await findUserId(db, SECOND_CLIENT.email);
    const [secondOrderId] = await placeOrders(app, secondClient, 1);
    await deliverOrderAsCourier(app, db, courier.courierProfileId, courier.cookies, orderIds[0]);
    await submitReview(app, client, orderIds[0], { rating: 5, comment: 'Отлично' }).expect(201);
    await deliverOrderAsCourier(app, db, courier.courierProfileId, courier.cookies, secondOrderId);
    await submitReview(app, secondClient, secondOrderId, { rating: 4 }).expect(201);

    await deleteAdminUser(app, admin, secondClientId).expect(HttpStatus.OK);

    const list = await getCourierReviews(app, courier.cookies).expect(HttpStatus.OK);
    expect(list.body.summary).toEqual({ ratingAverage: 4.5, ratingCount: 2 });
    expect(list.body.items).toHaveLength(2);
  });
});
