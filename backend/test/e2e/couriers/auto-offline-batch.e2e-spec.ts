import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { asc, eq, inArray } from 'drizzle-orm';
import { ROW_LOCK_NO_KEY_UPDATE } from '@/common/constants/database.constants';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { courierProfiles } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import {
  COURIER_AUTO_OFFLINE_BATCH_SIZE,
  COURIER_AUTO_OFFLINE_TIMEOUT_MS,
} from '@/modules/couriers/constants/couriers.constants';
import { CourierAutoOfflineService } from '@/modules/couriers/services/courier-auto-offline.service';
import { createTestApp } from '@test/support/app';
import { insertBareCouriers } from '@test/support/assignment';
import { registerUser } from '@test/support/auth';
import {
  assignOrder,
  CAR,
  COURIER_ACCOUNT,
  createCourier,
  findCourierProfileId,
  putAvailability,
  putVehicle,
} from '@test/support/couriers';
import { whileRowsAreHeld } from '@test/support/locks';
import { MINSK_PICKUP } from '@test/support/fixtures';
import { placeOrders } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';

describe('Courier auto-offline batch & timestamp invariants (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let autoOffline: CourierAutoOfflineService;
  let cookies: string;
  let mainCourierId: number;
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
    mainCourierId = await findCourierProfileId(db, COURIER_ACCOUNT.email);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should clear stale leftover location when starting a new shift and grant full 5-min grace', async () => {
    const stale = new Date('2026-12-06T10:00:00.000Z');
    await db
      .update(courierProfiles)
      .set({ currentLat: 53.9, currentLng: 27.56, locationUpdatedAt: stale })
      .where(eq(courierProfiles.courierProfileId, mainCourierId));

    await putAvailability(app, cookies, { isAvailable: true }).expect(HttpStatus.OK);
    const [fresh] = await db
      .select()
      .from(courierProfiles)
      .where(eq(courierProfiles.courierProfileId, mainCourierId));
    expect(fresh.locationUpdatedAt).toBeNull();
    expect(fresh.availableSince).not.toBeNull();

    const beforeGrace = new Date(
      fresh.availableSince!.getTime() + COURIER_AUTO_OFFLINE_TIMEOUT_MS - 5_000,
    );
    expect((await autoOffline.reconcile(beforeGrace)).transitionedCount).toBe(0);
  });

  it('should not starve eligible couriers beyond 100 when protected and locked couriers precede them', async () => {
    await putAvailability(app, cookies, { isAvailable: true }).expect(HttpStatus.OK);
    const { cookies: clientCookies } = await registerUser(app);
    const [orderId] = await placeOrders(app, clientCookies, 1);
    await assignOrder(db, orderId, mainCourierId, ORDER_STATUS.IN_TRANSIT);

    const extraCount = COURIER_AUTO_OFFLINE_BATCH_SIZE + 8;
    const extraIds = await insertBareCouriers(db, extraCount);
    const allIds = [mainCourierId, ...extraIds];
    const stale = new Date('2026-12-06T11:00:00.000Z');
    const now = new Date(stale.getTime() + COURIER_AUTO_OFFLINE_TIMEOUT_MS + 60_000);

    await db
      .update(courierProfiles)
      .set({
        isAvailable: true,
        availableSince: stale,
        currentLat: MINSK_PICKUP.latitude,
        currentLng: MINSK_PICKUP.longitude,
        locationUpdatedAt: stale,
      })
      .where(inArray(courierProfiles.courierProfileId, allIds));

    const lockedId = extraIds[0];
    const result = await whileRowsAreHeld(
      db,
      (tx) =>
        tx
          .select({ id: courierProfiles.courierProfileId })
          .from(courierProfiles)
          .where(eq(courierProfiles.courierProfileId, lockedId))
          .for(ROW_LOCK_NO_KEY_UPDATE),
      () => autoOffline.reconcile(now),
    );

    expect(result.transitionedCount).toBe(extraCount - 1);
    expect(result.courierProfileIds).not.toContain(mainCourierId);
    expect(result.courierProfileIds).not.toContain(lockedId);

    const remaining = await db
      .select({ id: courierProfiles.courierProfileId, isAvailable: courierProfiles.isAvailable })
      .from(courierProfiles)
      .where(inArray(courierProfiles.courierProfileId, allIds))
      .orderBy(asc(courierProfiles.courierProfileId));
    expect(remaining.filter((row) => row.isAvailable).map((row) => row.id)).toEqual([
      mainCourierId,
      lockedId,
    ]);

    const secondPass = await autoOffline.reconcile(now);
    expect(secondPass.courierProfileIds).toEqual([lockedId]);
  });
});
