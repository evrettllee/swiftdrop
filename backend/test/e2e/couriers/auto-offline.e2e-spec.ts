import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { courierProfiles, courierShifts, orders } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { COURIER_AUTO_OFFLINE_TIMEOUT_MS } from '@/modules/couriers/constants/couriers.constants';
import { CourierAutoOfflineService } from '@/modules/couriers/services/courier-auto-offline.service';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import {
  assignOrder,
  CAR,
  COURIER_ACCOUNT,
  createCourier,
  findCourierProfileId,
  getCourierMe,
  placeCourierAt,
  putAvailability,
  putVehicle,
} from '@test/support/couriers';
import { MINSK_PICKUP } from '@test/support/fixtures';
import { placeOrders, setOrderStatus } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';

describe('Courier auto-offline reconciliation (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let autoOffline: CourierAutoOfflineService;
  let cookies: string;
  let courierId: number;
  const getRoute = jest.fn();

  beforeAll(async () => {
    app = await createTestApp([{ token: OsrmService, useValue: { getRoute } }]);
    db = app.get<Database>(DRIZZLE);
    autoOffline = app.get(CourierAutoOfflineService);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    cookies = await createCourier(app, db);
    await putVehicle(app, cookies, CAR).expect(HttpStatus.OK);
    await putAvailability(app, cookies, { isAvailable: true }).expect(HttpStatus.OK);
    courierId = await findCourierProfileId(db, COURIER_ACCOUNT.email);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should respect initial grace window and take courier offline at exact 5 minute expiry', async () => {
    const start = new Date('2026-12-06T12:00:00.000Z');
    await db
      .update(courierProfiles)
      .set({ availableSince: start, locationUpdatedAt: null })
      .where(eq(courierProfiles.courierProfileId, courierId));

    const beforeExpiry = new Date(start.getTime() + COURIER_AUTO_OFFLINE_TIMEOUT_MS - 1_000);
    expect((await autoOffline.reconcile(beforeExpiry)).transitionedCount).toBe(0);

    const atExpiry = new Date(start.getTime() + COURIER_AUTO_OFFLINE_TIMEOUT_MS);
    expect((await autoOffline.reconcile(atExpiry)).courierProfileIds).toEqual([courierId]);

    const [profile] = await db
      .select()
      .from(courierProfiles)
      .where(eq(courierProfiles.courierProfileId, courierId));
    expect(profile).toMatchObject({
      isAvailable: false,
      currentLat: null,
      currentLng: null,
      locationUpdatedAt: null,
      availableSince: null,
    });
    expect(profile.autoOfflineAt?.toISOString()).toBe(atExpiry.toISOString());

    const [shift] = await db
      .select()
      .from(courierShifts)
      .where(eq(courierShifts.courierId, courierId));
    expect(shift.endedAt).not.toBeNull();
  });

  it('should keep active deliveries protected and reconcile after delivery completion', async () => {
    const start = new Date(Date.now() + 1_000);
    await placeCourierAt(db, courierId, MINSK_PICKUP, start);
    const { cookies: clientCookies } = await registerUser(app);
    const [orderId] = await placeOrders(app, clientCookies, 1);
    await assignOrder(db, orderId, courierId, ORDER_STATUS.PICKED_UP);

    const staleCheck = new Date(start.getTime() + COURIER_AUTO_OFFLINE_TIMEOUT_MS + 60_000);
    expect((await autoOffline.reconcile(staleCheck)).transitionedCount).toBe(0);

    const [order] = await db.select().from(orders).where(eq(orders.orderId, orderId));
    expect(order.status).toBe(ORDER_STATUS.PICKED_UP);
    expect(order.courierId).toBe(courierId);

    await setOrderStatus(db, orderId, ORDER_STATUS.DELIVERED);
    expect((await autoOffline.reconcile(staleCheck)).courierProfileIds).toEqual([courierId]);
  });

  it('should clear autoOfflineAt on manual offline or returning online and avoid duplicate parallel runs', async () => {
    const start = new Date(Date.now() + 1_000);
    await placeCourierAt(db, courierId, MINSK_PICKUP, start);
    const expiry = new Date(start.getTime() + COURIER_AUTO_OFFLINE_TIMEOUT_MS);

    const [first, second] = await Promise.all([
      autoOffline.reconcile(expiry),
      autoOffline.reconcile(expiry),
    ]);
    expect(first.transitionedCount + second.transitionedCount).toBe(1);

    const meAfterAuto = await getCourierMe(app, cookies).expect(HttpStatus.OK);
    expect(meAfterAuto.body.autoOfflineAt).toBe(expiry.toISOString());

    await putAvailability(app, cookies, { isAvailable: true }).expect(HttpStatus.OK);
    const meBackOnline = await getCourierMe(app, cookies).expect(HttpStatus.OK);
    expect(meBackOnline.body.autoOfflineAt).toBeNull();

    await putAvailability(app, cookies, { isAvailable: false }).expect(HttpStatus.OK);
    const meManualOffline = await getCourierMe(app, cookies).expect(HttpStatus.OK);
    expect(meManualOffline.body.autoOfflineAt).toBeNull();
  });
});
