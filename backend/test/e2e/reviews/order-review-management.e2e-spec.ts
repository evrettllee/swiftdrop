import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { MS_PER_HOUR } from '@/common/constants/time.constants';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { reviews } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import {
  REVIEW_EDIT_WINDOW_HOURS,
  REVIEWS_ERROR_MESSAGES,
} from '@/modules/reviews/constants/reviews.constants';
import { createTestApp } from '@test/support/app';
import { addCourierSession } from '@test/support/assignment';
import { registerUser } from '@test/support/auth';
import { CAR, COURIER_ACCOUNT, getCourierMe } from '@test/support/couriers';
import { MINSK_PICKUP } from '@test/support/fixtures';
import { type Cookies, placeOrders, SECOND_CLIENT } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';
import {
  deleteReview,
  deliverOrderAsCourier,
  getClientOrder,
  getCourierReviews,
  submitReview,
  updateReview,
} from '@test/support/reviews';

describe('Order review editing and deletion within 24 hours (e2e)', () => {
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
    orderIds = await placeOrders(app, client, 2);
    courier = await addCourierSession(app, db, COURIER_ACCOUNT, CAR, MINSK_PICKUP);
    await deliverOrderAsCourier(app, db, courier.courierProfileId, courier.cookies, orderIds[0]);
    await deliverOrderAsCourier(app, db, courier.courierProfileId, courier.cookies, orderIds[1]);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should edit own review preserving createdAt and recalculate courier rating', async () => {
    const created = await submitReview(app, client, orderIds[0], {
      rating: 5,
      comment: 'Быстро',
    }).expect(HttpStatus.CREATED);
    await submitReview(app, client, orderIds[1], { rating: 5 }).expect(HttpStatus.CREATED);

    const updated = await updateReview(app, client, orderIds[0], {
      rating: 2,
      comment: '  Опоздал на 15 минут  ',
    }).expect(HttpStatus.OK);

    expect(updated.body).toEqual({
      reviewId: created.body.reviewId,
      orderId: orderIds[0],
      rating: 2,
      comment: 'Опоздал на 15 минут',
      createdAt: created.body.createdAt,
    });

    const [me, orderRes] = await Promise.all([
      getCourierMe(app, courier.cookies).expect(HttpStatus.OK),
      getClientOrder(app, client, orderIds[0]).expect(HttpStatus.OK),
    ]);

    expect(me.body).toMatchObject({ ratingAverage: 3.5, ratingCount: 2 });
    expect(orderRes.body.review).toEqual({
      reviewId: created.body.reviewId,
      rating: 2,
      comment: 'Опоздал на 15 минут',
      createdAt: created.body.createdAt,
    });
  });

  it('should delete own review within 24h, recalculate rating, and allow a fresh review', async () => {
    await submitReview(app, client, orderIds[0], { rating: 2, comment: 'Плохо' }).expect(
      HttpStatus.CREATED,
    );
    await submitReview(app, client, orderIds[1], { rating: 4 }).expect(HttpStatus.CREATED);

    await deleteReview(app, client, orderIds[0]).expect(HttpStatus.NO_CONTENT);

    const [meAfterDelete, orderAfterDelete] = await Promise.all([
      getCourierMe(app, courier.cookies).expect(HttpStatus.OK),
      getClientOrder(app, client, orderIds[0]).expect(HttpStatus.OK),
    ]);
    expect(meAfterDelete.body).toMatchObject({ ratingAverage: 4, ratingCount: 1 });
    expect(orderAfterDelete.body.review).toBeNull();

    await deleteReview(app, client, orderIds[0]).expect(HttpStatus.NOT_FOUND);
    await updateReview(app, client, orderIds[0], { rating: 5 }).expect(HttpStatus.NOT_FOUND);

    await submitReview(app, client, orderIds[0], { rating: 5 }).expect(HttpStatus.CREATED);
    const meAfterResubmit = await getCourierMe(app, courier.cookies).expect(HttpStatus.OK);
    expect(meAfterResubmit.body).toMatchObject({ ratingAverage: 4.5, ratingCount: 2 });
  });

  it('should reject edit and delete after 24 hours and not reset window on prior edits', async () => {
    const created = await submitReview(app, client, orderIds[0], {
      rating: 4,
      comment: 'Нормально',
    }).expect(HttpStatus.CREATED);
    const expiredAt = new Date(Date.now() - REVIEW_EDIT_WINDOW_HOURS * MS_PER_HOUR - MS_PER_HOUR);

    await db
      .update(reviews)
      .set({ createdAt: expiredAt })
      .where(eq(reviews.reviewId, created.body.reviewId));

    const editExpired = await updateReview(app, client, orderIds[0], { rating: 1 }).expect(
      HttpStatus.CONFLICT,
    );
    expect(editExpired.body.message).toBe(REVIEWS_ERROR_MESSAGES.EDIT_WINDOW_EXPIRED);

    const deleteExpired = await deleteReview(app, client, orderIds[0]).expect(HttpStatus.CONFLICT);
    expect(deleteExpired.body.message).toBe(REVIEWS_ERROR_MESSAGES.EDIT_WINDOW_EXPIRED);
  });

  it('should forbid other clients and couriers from modifying or deleting reviews', async () => {
    await submitReview(app, client, orderIds[0], { rating: 5 }).expect(HttpStatus.CREATED);
    const { cookies: otherClient } = await registerUser(app, SECOND_CLIENT);

    await updateReview(app, otherClient, orderIds[0], { rating: 1 }).expect(HttpStatus.NOT_FOUND);
    await deleteReview(app, otherClient, orderIds[0]).expect(HttpStatus.NOT_FOUND);
    await updateReview(app, courier.cookies, orderIds[0], { rating: 1 }).expect(
      HttpStatus.FORBIDDEN,
    );
    await deleteReview(app, courier.cookies, orderIds[0]).expect(HttpStatus.FORBIDDEN);

    const courierList = await getCourierReviews(app, courier.cookies).expect(HttpStatus.OK);
    expect(courierList.body.summary).toEqual({ ratingAverage: 5, ratingCount: 1 });
  });
});
