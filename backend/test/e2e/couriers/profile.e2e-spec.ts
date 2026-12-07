import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { courierProfiles } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import {
  assignOrder,
  COURIER_ACCOUNT,
  createCourier,
  findCourierProfileId,
  getCourierMe,
} from '@test/support/couriers';
import { placeOrders } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';

describe('Courier profile (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  const getRoute = jest.fn();

  beforeAll(async () => {
    app = await createTestApp([{ token: OsrmService, useValue: { getRoute } }]);
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should create an empty profile when the courier opens the cabinet for the first time', async () => {
    const cookies = await createCourier(app, db);

    const response = await getCourierMe(app, cookies).expect(HttpStatus.OK);

    expect(response.body).toEqual({
      isAvailable: false,
      vehicle: null,
      activeOrderId: null,
      ratingAverage: null,
      ratingCount: 0,
      autoOfflineAt: null,
    });
    expect(await db.select().from(courierProfiles)).toHaveLength(1);
  });

  it('should keep one profile when the cabinet is opened twice at once', async () => {
    const cookies = await createCourier(app, db);

    await Promise.all([
      getCourierMe(app, cookies).expect(HttpStatus.OK),
      getCourierMe(app, cookies).expect(HttpStatus.OK),
    ]);

    expect(await db.select().from(courierProfiles)).toHaveLength(1);
  });

  it('should return the active order when the courier carries one', async () => {
    const courierCookies = await createCourier(app, db);
    await getCourierMe(app, courierCookies).expect(HttpStatus.OK);
    const courierProfileId = await findCourierProfileId(db, COURIER_ACCOUNT.email);
    const { cookies: clientCookies } = await registerUser(app);
    const [orderId] = await placeOrders(app, clientCookies, 1);
    await assignOrder(db, orderId, courierProfileId, ORDER_STATUS.PICKED_UP);

    const response = await getCourierMe(app, courierCookies).expect(HttpStatus.OK);

    expect(response.body.activeOrderId).toBe(orderId);
  });

  it('should return 403 when a client opens the courier cabinet', async () => {
    const { cookies } = await registerUser(app);

    await getCourierMe(app, cookies).expect(HttpStatus.FORBIDDEN);
  });
});
