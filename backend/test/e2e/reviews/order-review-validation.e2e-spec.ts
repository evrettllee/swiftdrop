import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { REVIEW_FIELD_LENGTH } from '@/common/constants/field-lengths.constants';
import { NUL_CHARACTER } from '@/common/constants/list.constants';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orders } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { REVIEWS_ERROR_MESSAGES } from '@/modules/reviews/constants/reviews.constants';
import { createTestApp } from '@test/support/app';
import { addCourierSession } from '@test/support/assignment';
import { registerUser } from '@test/support/auth';
import {
  assignOrder,
  CAR,
  COURIER_ACCOUNT,
  getCourierMe,
  SECOND_COURIER_ACCOUNT,
} from '@test/support/couriers';
import { MINSK_PICKUP } from '@test/support/fixtures';
import { createManager } from '@test/support/manager';
import { postReassign } from '@test/support/manager-assignment';
import { type Cookies, placeOrders, setOrderStatus } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';
import { deliverOrderAsCourier, submitReview } from '@test/support/reviews';

const REASSIGN_REASON = 'Переназначение по маршруту';

describe('Order review validation and reassignment (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let client: Cookies;
  let manager: string;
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
  });

  afterAll(async () => {
    await app.close();
  });

  it('should normalize whitespace comment to null and accept boundary 500 chars', async () => {
    await deliverOrderAsCourier(app, db, courier.courierProfileId, courier.cookies, orderId);
    const res1 = await submitReview(app, client, orderId, { rating: 1, comment: '   ' }).expect(
      HttpStatus.CREATED,
    );
    expect(res1.body.comment).toBeNull();

    const [secondOrderId, thirdOrderId] = await placeOrders(app, client, 2);
    const exact = 'б'.repeat(REVIEW_FIELD_LENGTH.COMMENT);
    await deliverOrderAsCourier(app, db, courier.courierProfileId, courier.cookies, secondOrderId);
    await deliverOrderAsCourier(app, db, courier.courierProfileId, courier.cookies, thirdOrderId);

    const res2 = await submitReview(app, client, secondOrderId, {
      rating: 5,
      comment: `  ${exact}  `,
    }).expect(HttpStatus.CREATED);
    expect(res2.body.comment).toBe(exact);

    const res3 = await submitReview(app, client, thirdOrderId, { rating: 3 }).expect(
      HttpStatus.CREATED,
    );
    expect(res3.body.comment).toBeNull();
  });

  it.each([
    {},
    { rating: 0 },
    { rating: 6 },
    { rating: 4.5 },
    { rating: '5' },
    { rating: 5, comment: 'а'.repeat(REVIEW_FIELD_LENGTH.COMMENT + 1) },
    { rating: 5, comment: `abc${NUL_CHARACTER}def` },
    { rating: 5, comment: 123 },
    { rating: 5, clientId: 1 },
    { rating: 5, courierId: 1 },
    { rating: 5, orderId: 1 },
  ])('should reject invalid payload %j with 400', async (payload) => {
    await deliverOrderAsCourier(app, db, courier.courierProfileId, courier.cookies, orderId);
    await submitReview(app, client, orderId, payload).expect(HttpStatus.BAD_REQUEST);
  });

  it('should reject a delivered order without an assigned courier', async () => {
    await setOrderStatus(db, orderId, ORDER_STATUS.DELIVERED);

    const res = await submitReview(app, client, orderId, { rating: 5 }).expect(HttpStatus.CONFLICT);
    expect(res.body.message).toBe(REVIEWS_ERROR_MESSAGES.COURIER_NOT_ASSIGNED);
  });

  it('should attribute review to the final reassigned courier after delivery', async () => {
    const second = await addCourierSession(app, db, SECOND_COURIER_ACCOUNT, CAR, MINSK_PICKUP);
    await assignOrder(db, orderId, courier.courierProfileId, ORDER_STATUS.COURIER_ASSIGNED);
    await postReassign(app, manager, orderId, {
      courierId: second.courierProfileId,
      expectedCourierId: courier.courierProfileId,
      reason: REASSIGN_REASON,
    }).expect(HttpStatus.OK);
    await deliverOrderAsCourier(app, db, second.courierProfileId, second.cookies, orderId);

    await submitReview(app, client, orderId, { rating: 4 }).expect(HttpStatus.CREATED);

    const firstMe = await getCourierMe(app, courier.cookies).expect(HttpStatus.OK);
    const secondMe = await getCourierMe(app, second.cookies).expect(HttpStatus.OK);
    expect(firstMe.body).toMatchObject({ ratingAverage: null, ratingCount: 0 });
    expect(secondMe.body).toMatchObject({ ratingAverage: 4, ratingCount: 1 });
    expect((await db.select().from(orders).where(eq(orders.orderId, orderId)))[0]?.courierId).toBe(
      second.courierProfileId,
    );
  });
});
