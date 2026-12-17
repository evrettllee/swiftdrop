import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orders } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { ORDER_STATUS_GROUP, ORDERS_FIRST_PAGE } from '@/modules/orders/constants/orders.constants';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import { APP_HOOK_TIMEOUT_MS } from '@test/support/constants';
import { VALID_ORDER_PRICE } from '@test/support/fixtures';
import { getOrders, placeOrders, SECOND_CLIENT } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';
import { statusChange } from '@test/support/order-status';

type ListBody = { items: { orderId: number }[] };

function idsOf(body: ListBody): number[] {
  return body.items.map((item) => item.orderId);
}

describe('Orders list (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  const getRoute = jest.fn();

  beforeAll(async () => {
    app = await createTestApp([{ token: OsrmService, useValue: { getRoute } }]);
    db = app.get<Database>(DRIZZLE);
  }, APP_HOOK_TIMEOUT_MS);

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('should return an empty first page when the client has no orders', async () => {
    const { cookies } = await registerUser(app);

    const response = await getOrders(app, cookies).expect(HttpStatus.OK);

    expect(response.body).toEqual({
      items: [],
      total: 0,
      page: ORDERS_FIRST_PAGE,
      limit: 20,
      until: null,
    });
  });

  it('should return only the orders of the current client when other clients have orders', async () => {
    const { cookies } = await registerUser(app);
    const { cookies: otherCookies } = await registerUser(app, SECOND_CLIENT);
    const ownIds = await placeOrders(app, cookies, 2);
    await placeOrders(app, otherCookies, 1);

    const response = await getOrders(app, cookies).expect(HttpStatus.OK);

    expect(response.body.total).toBe(2);
    expect(idsOf(response.body)).toEqual([...ownIds].reverse());
  });

  it('should return the newest order first when the client has several orders', async () => {
    const { cookies } = await registerUser(app);
    const ids = await placeOrders(app, cookies, 3);

    const response = await getOrders(app, cookies).expect(HttpStatus.OK);

    expect(idsOf(response.body)).toEqual([...ids].reverse());
  });

  it('should return the requested page and the total when the page size is smaller than the count', async () => {
    const { cookies } = await registerUser(app);
    const ids = await placeOrders(app, cookies, 3);

    const response = await getOrders(app, cookies, { page: 2, limit: 2 }).expect(HttpStatus.OK);

    expect(response.body).toMatchObject({ total: 3, page: 2, limit: 2 });
    expect(idsOf(response.body)).toEqual([ids[0]]);
  });

  it('should split orders into active and finished when a group of statuses is given', async () => {
    const { cookies } = await registerUser(app);
    const [finishedId, activeId] = await placeOrders(app, cookies, 2);
    await db
      .update(orders)
      .set(statusChange(ORDER_STATUS.DELIVERED))
      .where(eq(orders.orderId, finishedId));

    const finished = await getOrders(app, cookies, { status: ORDER_STATUS_GROUP.FINISHED }).expect(
      HttpStatus.OK,
    );
    const active = await getOrders(app, cookies, { status: ORDER_STATUS_GROUP.ACTIVE }).expect(
      HttpStatus.OK,
    );

    expect(idsOf(finished.body)).toEqual([finishedId]);
    expect(idsOf(active.body)).toEqual([activeId]);
  });

  it('should return the status, the price and both addresses when an order is listed', async () => {
    const { cookies } = await registerUser(app);
    await placeOrders(app, cookies, 1);

    const response = await getOrders(app, cookies).expect(HttpStatus.OK);

    expect(response.body.items[0]).toMatchObject({
      status: ORDER_STATUS.PENDING,
      price: VALID_ORDER_PRICE,
      currency: 'BYN',
      pickup: { city: 'Минск', street: 'ул. Свердлова', house: '13а', apartment: null },
      delivery: { city: 'Минск', street: 'пр-т Притыцкого', house: '83', apartment: '47' },
      courier: null,
    });
  });
});
