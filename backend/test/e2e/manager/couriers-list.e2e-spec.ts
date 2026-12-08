import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { VEHICLE_TYPE } from '@/common/enums/vehicle-type.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { courierProfiles, reviews, userAvatars, vehicles } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { MANAGER_COURIERS_ROUTES } from '@/modules/manager/constants/manager-couriers-map.constants';
import { createTestApp } from '@test/support/app';
import { COOKIE_HEADER, registerUser } from '@test/support/auth';
import { placeCourierAt } from '@test/support/couriers';
import { MAP_STALE_AT, seedCouriersMap } from '@test/support/couriers-map';
import { MINSK_PICKUP } from '@test/support/fixtures';
import { getApi } from '@test/support/http';
import { createManager } from '@test/support/manager';
import { type Cookies, placeOrders, setOrderStatus } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';
import { eq } from 'drizzle-orm';

describe('Manager couriers list (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let client: Cookies;
  let clientId: number;
  let manager: string;
  let courierCookies: string;
  let orderIds: number[];
  let freeCourierId: number;
  let noSignalCourierId: number;
  const getRoute = jest.fn();

  beforeAll(async () => {
    app = await createTestApp([{ token: OsrmService, useValue: { getRoute } }]);
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    const registered = await registerUser(app);
    client = registered.cookies;
    clientId = registered.body.user.userId;
    orderIds = await placeOrders(app, client, 4);
    await setOrderStatus(db, orderIds[1], ORDER_STATUS.CONFIRMED);
    await setOrderStatus(db, orderIds[2], ORDER_STATUS.DELIVERED);
    const seeded = await seedCouriersMap(app, db, orderIds);
    freeCourierId = seeded.ids.free;
    noSignalCourierId = seeded.ids.noSignal;
    courierCookies = seeded.freeCookies;
    manager = await createManager(app, db);
  });

  afterAll(async () => {
    await app.close();
  });

  function listCouriers(cookies: string | null, query: Record<string, string | number> = {}) {
    const req = getApi(app, MANAGER_COURIERS_ROUTES.BASE).query(query);
    return cookies === null ? req : req.set(COOKIE_HEADER, cookies);
  }

  it('should enforce manager-only authorization and reject invalid query params', async () => {
    await listCouriers(manager).expect(HttpStatus.OK);
    await listCouriers(client).expect(HttpStatus.FORBIDDEN);
    await listCouriers(courierCookies).expect(HttpStatus.FORBIDDEN);
    await listCouriers(null).expect(HttpStatus.UNAUTHORIZED);
    await listCouriers(manager, { sort: 'unknown:asc' }).expect(HttpStatus.BAD_REQUEST);
  });

  it('should return paginated items with avatars, ratings, active orders, and sort with nulls last', async () => {
    const [profile] = await db
      .select({ userId: courierProfiles.userId })
      .from(courierProfiles)
      .where(eq(courierProfiles.courierProfileId, freeCourierId));
    await db.insert(userAvatars).values({
      userId: profile.userId,
      objectKey: `avatars/${profile.userId}.webp`,
      sizeBytes: 1200,
    });
    await db.insert(reviews).values({
      orderId: orderIds[2],
      courierId: freeCourierId,
      clientId,
      rating: 5,
      comment: 'Отлично',
    });
    await db
      .update(vehicles)
      .set({ type: VEHICLE_TYPE.FOOT })
      .where(eq(vehicles.courierProfileId, noSignalCourierId));

    const ratedRes = await listCouriers(manager, { sort: 'rating:desc', limit: 2, page: 1 }).expect(
      HttpStatus.OK,
    );
    expect(ratedRes.body.total).toBe(4);
    expect(ratedRes.body.items).toHaveLength(2);
    expect(ratedRes.body.items[0]).toMatchObject({
      courierId: freeCourierId,
      avatarUrl: expect.stringMatching(
        new RegExp(`^/api/manager/couriers/${freeCourierId}/avatar\\?v=\\d+$`),
      ),
      ratingAverage: 5,
      ratingCount: 1,
    });
    expect(ratedRes.body.items[1].ratingAverage).toBeNull();

    const page2 = await listCouriers(manager, {
      sort: 'name:asc',
      limit: 2,
      page: 2,
      until: ratedRes.body.until,
    }).expect(HttpStatus.OK);
    expect(page2.body.items.map((item: { courierId: number }) => item.courierId)).not.toContain(
      freeCourierId,
    );

    const activityRes = await listCouriers(manager, { sort: 'activity:asc' }).expect(HttpStatus.OK);
    expect(activityRes.body.items[0].courierId).toBe(noSignalCourierId);

    await placeCourierAt(
      db,
      freeCourierId,
      MINSK_PICKUP,
      new Date(MAP_STALE_AT.getTime() - 60_000),
    );
    const vehicleRes = await listCouriers(manager, { sort: 'vehicle:asc' }).expect(HttpStatus.OK);
    expect(vehicleRes.body.items[0].vehicleType).toBe(VEHICLE_TYPE.FOOT);

    const activeAsc = await listCouriers(manager, { sort: 'activeOrder:asc' }).expect(
      HttpStatus.OK,
    );
    expect(activeAsc.body.items[0].activeOrder).not.toBeNull();
    expect(activeAsc.body.items.at(-1).activeOrder).toBeNull();

    const phoneAsc = await listCouriers(manager, { sort: 'phone:asc' }).expect(HttpStatus.OK);
    expect(phoneAsc.body.items).toHaveLength(4);
  });
});
