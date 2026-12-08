import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { reviews, users } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { REVIEWS_ERROR_MESSAGES } from '@/modules/reviews/constants/reviews.constants';
import { createAdmin, findUserId } from '@test/support/admin';
import { deleteAdminUser } from '@test/support/admin-access';
import { createTestApp } from '@test/support/app';
import { addCourierSession } from '@test/support/assignment';
import { registerUser, validRegistration } from '@test/support/auth';
import { assignOrder, CAR, COURIER_ACCOUNT } from '@test/support/couriers';
import { MINSK_PICKUP } from '@test/support/fixtures';
import { createManager, getManagerOrder } from '@test/support/manager';
import { type Cookies, placeOrders, SECOND_CLIENT, setOrderStatus } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';
import { deliverOrderAsCourier, getClientOrder, submitReview } from '@test/support/reviews';

describe('Order review submission (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let client: Cookies;
  let manager: string;
  let admin: string;
  let courier: { courierProfileId: number; cookies: string };
  let orderId: number;
  const getRoute = jest.fn();

  beforeAll(async () => {
    app = await createTestApp([{ token: OsrmService, useValue: { getRoute } }]);
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    ({ cookies: client } = await registerUser(app));
    [orderId] = await placeOrders(app, client, 1);
    courier = await addCourierSession(app, db, COURIER_ACCOUNT, CAR, MINSK_PICKUP);
    manager = await createManager(app, db);
    admin = await createAdmin(app, db);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should create a review for a delivered order and expose it in order details', async () => {
    await deliverOrderAsCourier(app, db, courier.courierProfileId, courier.cookies, orderId);

    const created = await submitReview(app, client, orderId, {
      rating: 5,
      comment: '  Быстро и аккуратно  ',
    }).expect(HttpStatus.CREATED);

    expect(created.body).toEqual({
      reviewId: expect.any(Number),
      orderId,
      rating: 5,
      comment: 'Быстро и аккуратно',
      createdAt: expect.any(String),
    });

    const clientOrder = await getClientOrder(app, client, orderId).expect(HttpStatus.OK);
    expect(clientOrder.body.review).toEqual({
      reviewId: created.body.reviewId,
      rating: 5,
      comment: 'Быстро и аккуратно',
      createdAt: created.body.createdAt,
    });

    const managerOrder = await getManagerOrder(app, manager, orderId).expect(HttpStatus.OK);
    expect(managerOrder.body.review).toEqual(clientOrder.body.review);
    expect(managerOrder.body.courier).toMatchObject({ ratingAverage: 5, ratingCount: 1 });
  });

  it('should reject unauthenticated, wrong-role, blocked and deleted clients', async () => {
    await deliverOrderAsCourier(app, db, courier.courierProfileId, courier.cookies, orderId);
    await submitReview(app, null, orderId, { rating: 5 }).expect(HttpStatus.UNAUTHORIZED);
    await submitReview(app, courier.cookies, orderId, { rating: 5 }).expect(HttpStatus.FORBIDDEN);
    await submitReview(app, manager, orderId, { rating: 5 }).expect(HttpStatus.FORBIDDEN);
    await submitReview(app, admin, orderId, { rating: 5 }).expect(HttpStatus.FORBIDDEN);

    const clientUserId = await findUserId(db, validRegistration.email);
    await db.update(users).set({ isBlocked: true }).where(eq(users.userId, clientUserId));
    await submitReview(app, client, orderId, { rating: 5 }).expect(HttpStatus.UNAUTHORIZED);

    await db.update(users).set({ isBlocked: false }).where(eq(users.userId, clientUserId));
    await deleteAdminUser(app, admin, clientUserId).expect(HttpStatus.OK);
    await submitReview(app, client, orderId, { rating: 5 }).expect(HttpStatus.UNAUTHORIZED);
  });

  it('should return 404 for foreign or missing orders and 400 for invalid id', async () => {
    await deliverOrderAsCourier(app, db, courier.courierProfileId, courier.cookies, orderId);
    const { cookies: otherClient } = await registerUser(app, SECOND_CLIENT);

    await submitReview(app, otherClient, orderId, { rating: 4 }).expect(HttpStatus.NOT_FOUND);
    await submitReview(app, client, orderId + 9999, { rating: 4 }).expect(HttpStatus.NOT_FOUND);
    await submitReview(app, client, 0, { rating: 4 }).expect(HttpStatus.BAD_REQUEST);
  });

  it('should reject review when order is not delivered', async () => {
    for (const status of [
      ORDER_STATUS.PENDING,
      ORDER_STATUS.CONFIRMED,
      ORDER_STATUS.CANCELLED,
      ORDER_STATUS.REJECTED,
    ]) {
      await setOrderStatus(db, orderId, status);
      const res = await submitReview(app, client, orderId, { rating: 5 }).expect(
        HttpStatus.CONFLICT,
      );
      expect(res.body.message).toBe(REVIEWS_ERROR_MESSAGES.ORDER_NOT_DELIVERED);
    }

    for (const status of [
      ORDER_STATUS.COURIER_ASSIGNED,
      ORDER_STATUS.PICKED_UP,
      ORDER_STATUS.IN_TRANSIT,
    ]) {
      await assignOrder(db, orderId, courier.courierProfileId, status);
      const res = await submitReview(app, client, orderId, { rating: 5 }).expect(
        HttpStatus.CONFLICT,
      );
      expect(res.body.message).toBe(REVIEWS_ERROR_MESSAGES.ORDER_NOT_DELIVERED);
    }
  });

  it('should allow only one review under sequential and concurrent submissions', async () => {
    await deliverOrderAsCourier(app, db, courier.courierProfileId, courier.cookies, orderId);

    const [first, second] = await Promise.all([
      submitReview(app, client, orderId, { rating: 5 }),
      submitReview(app, client, orderId, { rating: 3 }),
    ]);

    expect([first.status, second.status].sort((a, b) => a - b)).toEqual([
      HttpStatus.CREATED,
      HttpStatus.CONFLICT,
    ]);
    expect(await db.select().from(reviews).where(eq(reviews.orderId, orderId))).toHaveLength(1);

    const duplicate = await submitReview(app, client, orderId, { rating: 2 }).expect(
      HttpStatus.CONFLICT,
    );
    expect(duplicate.body.message).toBe(REVIEWS_ERROR_MESSAGES.ALREADY_REVIEWED);
  });
});
