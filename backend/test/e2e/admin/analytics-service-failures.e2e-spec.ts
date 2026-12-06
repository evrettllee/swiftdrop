import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { SERVICE_FAILURE_CODE as CODE } from '@/common/constants/service-failure-codes.constants';
import { SERVICE_NAME as NAME } from '@/common/enums/service-name.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { createTestApp } from '@test/support/app';
import { createAdmin } from '@test/support/admin';
import { getAdminAnalytics } from '@test/support/admin-analytics';
import { insertFailures } from '@test/support/admin-analytics-blocks';
import { ANALYTICS_PERIOD as PERIOD } from '@test/support/admin-analytics-plans';
import { resetTestData } from '@test/support/database';

const RECENT_PERIOD = { from: '2026-11-01', to: '2026-11-02' };

describe('Admin analytics service failures (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let admin: string;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DRIZZLE);
    await resetTestData(db);
    admin = await createAdmin(app, db);
    await insertFailures(db, [
      {
        service: NAME.NBRB,
        code: CODE.nbrb.SAVED_RATE_USED,
        lastAt: '2026-10-03T09:00:00Z',
        repeats: 6,
      },
      {
        service: NAME.MAIL,
        code: CODE.mail.SEND_FAILED,
        lastAt: '2026-10-04T10:00:00Z',
        repeats: 3,
      },
      {
        service: NAME.OSRM,
        code: CODE.osrm.TIMEOUT,
        lastAt: '2026-10-02T09:00:00Z',
        repeats: 2,
      },
      ...Array.from({ length: 25 }, (_, index) => ({
        service: NAME.OSRM,
        code: CODE.osrm.TIMEOUT,
        lastAt: new Date(Date.UTC(2026, 10, 1, 6, index)).toISOString(),
        message: `Route ${index}`,
      })),
    ]);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should paginate and sort service failures across the filtered dataset', async () => {
    const first = await getAdminAnalytics(app, admin, 'service/failures', {
      ...RECENT_PERIOD,
      page: '1',
      limit: '10',
      sort: 'lastAt:asc',
    }).expect(HttpStatus.OK);
    const second = await getAdminAnalytics(app, admin, 'service/failures', {
      ...RECENT_PERIOD,
      page: '2',
      limit: '10',
      sort: 'lastAt:asc',
    }).expect(HttpStatus.OK);
    const byRepeats = await getAdminAnalytics(app, admin, 'service/failures', {
      ...PERIOD,
      limit: '5',
      sort: 'repeats:desc',
    }).expect(HttpStatus.OK);

    expect(first.body).toMatchObject({ total: 25, page: 1, limit: 10, period: RECENT_PERIOD });
    expect(first.body.items.map((row: { message: string }) => row.message)).toEqual(
      Array.from({ length: 10 }, (_, index) => `Route ${index}`),
    );
    expect(second.body.items.map((row: { message: string }) => row.message)).toEqual(
      Array.from({ length: 10 }, (_, index) => `Route ${10 + index}`),
    );
    expect(byRepeats.body.items.map((row: { repeats: number }) => row.repeats)).toEqual([6, 3, 2]);
  });

  it('should reject unsupported service failures limit and sort values', async () => {
    await getAdminAnalytics(app, admin, 'service/failures', {
      ...RECENT_PERIOD,
      limit: '101',
    }).expect(HttpStatus.BAD_REQUEST);
    await getAdminAnalytics(app, admin, 'service/failures', {
      ...RECENT_PERIOD,
      sort: 'message:asc',
    }).expect(HttpStatus.BAD_REQUEST);
  });
});
