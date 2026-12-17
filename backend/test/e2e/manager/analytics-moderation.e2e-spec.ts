import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { ADMIN_ANALYTICS_ROUTES } from '@/modules/admin/constants/admin-analytics.constants';
import { MANAGER_ANALYTICS_ROUTES } from '@/modules/manager/constants/manager-analytics.constants';
import { createAdmin, findUserId } from '@test/support/admin';
import { buildOrders, getAdminAnalytics, type OrderPlan } from '@test/support/admin-analytics';
import { ANALYTICS_PERIOD as PERIOD } from '@test/support/admin-analytics-plans';
import { getAnalytics } from '@test/support/analytics';
import { getAnalyticsExport, readWorkbook, sheetRows } from '@test/support/analytics-export';
import { createTestApp } from '@test/support/app';
import { registerUser, validRegistration } from '@test/support/auth';
import {
  COURIER_ACCOUNT,
  createCourier,
  findCourierProfileId,
  getCourierMe,
} from '@test/support/couriers';
import { createManager } from '@test/support/manager';
import { insertPayment } from '@test/support/payments';
import { resetServiceArea } from '@test/support/pricing';
import { MANAGER_ACCOUNT } from '@test/support/users';

const PLANS: OrderPlan[] = [
  {
    createdAt: '2026-10-01T07:00:00Z',
    status: ORDER_STATUS.DELIVERED,
    price: '20.00',
    finishedAt: '2026-10-01T07:30:00Z',
    promisedAt: '2026-10-01T07:35:00Z',
    steps: [
      [ORDER_STATUS.AWAITING_CONFIRMATION, '2026-10-01T07:01:00Z', 'system'],
      [ORDER_STATUS.CONFIRMED, '2026-10-01T07:05:00Z', 'manager'],
      [ORDER_STATUS.COURIER_ASSIGNED, '2026-10-01T07:07:00Z', 'courier'],
      [ORDER_STATUS.DELIVERED, '2026-10-01T07:30:00Z', 'courier'],
    ],
  },
  {
    createdAt: '2026-10-01T08:00:00Z',
    status: ORDER_STATUS.AWAITING_CONFIRMATION,
    price: '12.00',
    steps: [[ORDER_STATUS.AWAITING_CONFIRMATION, '2026-10-01T08:01:00Z', 'system']],
  },
  {
    createdAt: '2026-10-02T09:00:00Z',
    status: ORDER_STATUS.REJECTED,
    price: '15.00',
    refundedAt: '2026-10-02T09:04:00Z',
    steps: [
      [ORDER_STATUS.AWAITING_CONFIRMATION, '2026-10-02T09:01:00Z', 'system'],
      [ORDER_STATUS.REJECTED, '2026-10-02T09:03:00Z', 'manager'],
    ],
  },
];

describe('Moderation-aware analytics and exports (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let admin: string;
  let manager: string;
  const getRoute = jest.fn();

  beforeAll(async () => {
    app = await createTestApp([{ token: OsrmService, useValue: { getRoute } }]);
    db = app.get<Database>(DRIZZLE);
    await resetServiceArea(db, getRoute);
    admin = await createAdmin(app, db);
    const client = await registerUser(app);
    await getCourierMe(app, await createCourier(app, db)).expect(HttpStatus.OK);
    manager = await createManager(app, db);
    const actors = {
      client: await findUserId(db, validRegistration.email),
      courier: await findUserId(db, COURIER_ACCOUNT.email),
      courierProfile: await findCourierProfileId(db, COURIER_ACCOUNT.email),
      manager: await findUserId(db, MANAGER_ACCOUNT.email),
    };
    const [deliveredId, awaitingId] = await buildOrders(app, db, client.cookies, actors, PLANS);
    const paidAt = (ts: string) => ({ status: PAYMENT_STATUS.PAID, paidAt: new Date(ts) });
    await insertPayment(db, deliveredId, { ...paidAt('2026-10-01T07:01:00Z'), amount: '20.00' });
    await insertPayment(db, deliveredId, { ...paidAt('2026-10-01T07:01:30Z'), amount: '20.00' });
    await insertPayment(db, awaitingId, { ...paidAt('2026-10-01T08:01:00Z'), amount: '12.00' });
  });

  afterAll(async () => app.close());

  it('should exclude moderation wait from search time, deduplicate paid attempts, and isolate rejected outcome', async () => {
    const mSummary = await getAnalytics(
      app,
      manager,
      MANAGER_ANALYTICS_ROUTES.SUMMARY,
      PERIOD,
    ).expect(HttpStatus.OK);
    expect(mSummary.body.kpis.delivered.current).toEqual({ delivered: 1, total: 3 });
    expect(mSummary.body.kpis.cancelled.current).toEqual({
      pct: 0,
      count: 0,
      by: { client: 0, system: 0, staff: 0 },
    });
    expect(mSummary.body.kpis.rejected.current).toEqual({ pct: 33.3, count: 1 });
    expect(mSummary.body.kpis.courierSearch.current).toEqual({ avgMin: 2, manual: 0 });
    expect(mSummary.body.kpis.revenue.current).toEqual({
      total: '32.00',
      avgCheck: '16.00',
      orders: 2,
    });
    expect(mSummary.body.days.slice(0, 2)).toEqual([
      { date: '2026-10-01', delivered: 1, cancelled: 0, rejected: 0, inProgress: 1 },
      { date: '2026-10-02', delivered: 0, cancelled: 0, rejected: 1, inProgress: 0 },
    ]);

    const aBiz = await getAdminAnalytics(
      app,
      admin,
      ADMIN_ANALYTICS_ROUTES.BUSINESS.split('/').at(-1)!,
      PERIOD,
    ).expect(HttpStatus.OK);
    expect(aBiz.body.funnel).toEqual({
      created: 3,
      paid: 3,
      confirmed: 1,
      courierAssigned: 1,
      delivered: 1,
    });
    expect(aBiz.body.losses).toMatchObject({ rejected: 1, inProgress: 1 });

    const aDel = await getAdminAnalytics(
      app,
      admin,
      ADMIN_ANALYTICS_ROUTES.DELIVERY.split('/').at(-1)!,
      PERIOD,
    ).expect(HttpStatus.OK);
    expect(aDel.body.kpis.averageSearchSeconds.value).toBe(120);
    expect(aDel.body.kpis.averageDeliveryMinutes.value).toBe(29);

    const aXlsx = await getAnalyticsExport(app, admin, 'admin', {
      ...PERIOD,
      format: 'xlsx',
      sections: 'summary',
    }).expect(HttpStatus.OK);
    const book = await readWorkbook(aXlsx.body as Buffer);
    const summaryMap = new Map(
      sheetRows(book.getWorksheet('Сводка')).map((row) => [row[1], row[2]]),
    );
    expect(summaryMap.get('Отклонено заказов')).toBe(1);
  });
});
