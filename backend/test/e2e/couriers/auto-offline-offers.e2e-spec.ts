import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import type { Socket } from 'socket.io-client';
import { ORDER_OFFER_STATUS } from '@/common/enums/order-offer-status.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orderOffers } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import {
  COURIER_LOCATION_FRESH_MS,
  COURIER_OFFERS_ROUTES,
  OFFER_ID_ROUTE_PARAM,
} from '@/modules/assignment/constants/assignment.constants';
import { CourierAutoOfflineJob } from '@/modules/assignment/jobs/courier-auto-offline.job';
import { AssignmentRoundService } from '@/modules/assignment/services/assignment-round.service';
import { COURIER_AUTO_OFFLINE_TIMEOUT_MS } from '@/modules/couriers/constants/couriers.constants';
import { SOCKET_EVENTS } from '@/modules/realtime/constants/socket-events.constants';
import { createTestApp } from '@test/support/app';
import { insertOffer } from '@test/support/assignment';
import { COOKIE_HEADER, registerUser } from '@test/support/auth';
import {
  CAR,
  COURIER_ACCOUNT,
  createCourier,
  findCourierProfileId,
  placeCourierAt,
  putAvailability,
  putVehicle,
} from '@test/support/couriers';
import { MINSK_PICKUP, ROUTE } from '@test/support/fixtures';
import { postApi } from '@test/support/http';
import { placeOrders, setOrderStatus } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';
import { connectAppSocket, listenTestApp, waitForEvent } from '@test/support/sockets';
import { createUserWithRole } from '@test/support/users';

const MANAGER_ACCOUNT = {
  firstName: 'Анна',
  lastName: 'Менеджер',
  email: 'manager-auto-offline@example.com',
  phone: '+375339990011',
  password: COURIER_ACCOUNT.password,
};

describe('Courier auto-offline offers and realtime events (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let baseUrl: string;
  let job: CourierAutoOfflineJob;
  let rounds: AssignmentRoundService;
  let courierCookies: string;
  let managerCookies: string;
  let courierId: number;
  let courierSocket: Socket | undefined;
  let managerSocket: Socket | undefined;
  const getRoute = jest.fn().mockResolvedValue(ROUTE);
  const isAvailable = jest.fn(() => true);

  beforeAll(async () => {
    app = await createTestApp([{ token: OsrmService, useValue: { getRoute, isAvailable } }]);
    db = app.get<Database>(DRIZZLE);
    baseUrl = await listenTestApp(app);
    job = app.get(CourierAutoOfflineJob);
    rounds = app.get(AssignmentRoundService);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    courierCookies = await createCourier(app, db);
    managerCookies = await createUserWithRole(app, db, MANAGER_ACCOUNT, ROLE.MANAGER);
    await putVehicle(app, courierCookies, CAR).expect(HttpStatus.OK);
    await putAvailability(app, courierCookies, { isAvailable: true }).expect(HttpStatus.OK);
    courierId = await findCourierProfileId(db, COURIER_ACCOUNT.email);
  });

  afterEach(() => {
    courierSocket?.disconnect();
    managerSocket?.disconnect();
    courierSocket = undefined;
    managerSocket = undefined;
  });

  afterAll(async () => {
    await app.close();
  });

  it('should keep assignment 2-min freshness separate from 5-min auto-offline timeout', async () => {
    const start = new Date(Date.now() + 1_000);
    await placeCourierAt(db, courierId, MINSK_PICKUP, start);
    const betweenThresholds = new Date(start.getTime() + COURIER_LOCATION_FRESH_MS + 60_000);

    await job.runScheduled(betweenThresholds);
    const { cookies: clientCookies } = await registerUser(app);
    const [orderId] = await placeOrders(app, clientCookies, 1);
    await setOrderStatus(db, orderId, ORDER_STATUS.CONFIRMED);

    await rounds.run(betweenThresholds);
    expect(await db.select().from(orderOffers)).toHaveLength(0);

    await placeCourierAt(db, courierId, MINSK_PICKUP, betweenThresholds);
    await rounds.run(betweenThresholds);
    expect(await db.select().from(orderOffers)).toMatchObject([
      { orderId, courierId, status: ORDER_OFFER_STATUS.PENDING },
    ]);
  });

  it('should expire pending offers, notify courier and staff, and refuse offer accept after auto-offline', async () => {
    courierSocket = await connectAppSocket(baseUrl, courierCookies);
    managerSocket = await connectAppSocket(baseUrl, managerCookies);
    const start = new Date(Date.now() + 1_000);
    await placeCourierAt(db, courierId, MINSK_PICKUP, start);

    const { cookies: clientCookies } = await registerUser(app);
    const [orderId] = await placeOrders(app, clientCookies, 1);
    await setOrderStatus(db, orderId, ORDER_STATUS.CONFIRMED);
    const expiry = new Date(start.getTime() + COURIER_AUTO_OFFLINE_TIMEOUT_MS);
    const offerId = await insertOffer(db, orderId, courierId, {
      expiresAt: new Date(expiry.getTime() + 60_000),
    });

    const courierNotice = waitForEvent<{ autoOfflineAt: string }>(
      courierSocket,
      SOCKET_EVENTS.COURIER_AUTO_OFFLINE,
    );
    const staffNotice = waitForEvent<{ courierId: number; kind: string }>(
      managerSocket,
      SOCKET_EVENTS.STAFF_COURIER,
    );
    const offerClosed = waitForEvent<{ offerId: number }>(
      courierSocket,
      SOCKET_EVENTS.OFFER_CLOSED,
    );

    await job.runScheduled(expiry);

    expect(await courierNotice).toEqual({ autoOfflineAt: expiry.toISOString() });
    expect(await staffNotice).toEqual({ courierId, kind: 'offline' });
    expect(await offerClosed).toEqual({ offerId });

    const [closedOffer] = await db
      .select({ status: orderOffers.status })
      .from(orderOffers)
      .where(eq(orderOffers.offerId, offerId));
    expect(closedOffer.status).toBe(ORDER_OFFER_STATUS.EXPIRED);

    const acceptPath = `${COURIER_OFFERS_ROUTES.BASE}/${COURIER_OFFERS_ROUTES.ACCEPT.replace(OFFER_ID_ROUTE_PARAM, String(offerId))}`;
    await postApi(app, acceptPath).set(COOKIE_HEADER, courierCookies).expect(HttpStatus.CONFLICT);
  });
});
