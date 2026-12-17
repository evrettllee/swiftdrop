import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { tariffs } from '@/database/schema';
import { createAdmin } from '@test/support/admin';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import { TEST_TARIFF } from '@test/support/constants';
import { resetTestData, seedServiceArea } from '@test/support/database';
import { createManager } from '@test/support/manager';
import { getTariffs } from '@test/support/manager-zones';

describe('Manager tariffs (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let manager: string;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetTestData(db);
    await seedServiceArea(db);
    manager = await createManager(app, db);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should allow only managers to read tariff options', async () => {
    const { cookies: client } = await registerUser(app);
    const admin = await createAdmin(app, db);

    await getTariffs(app, manager).expect(HttpStatus.OK);
    await getTariffs(app, client).expect(HttpStatus.FORBIDDEN);
    await getTariffs(app, admin).expect(HttpStatus.FORBIDDEN);
    await getTariffs(app, null).expect(HttpStatus.UNAUTHORIZED);
  });

  it('should return active tariffs with numeric rates, sorted by name, excluding inactive', async () => {
    await db.insert(tariffs).values([
      {
        name: 'Alpha tariff',
        pricePerKm: '1.85',
        pricePerKg: '0.90',
        minPrice: '9.50',
        fragileFee: '3.25',
        isActive: true,
      },
      {
        name: 'Archive tariff',
        pricePerKm: '2.50',
        pricePerKg: '1.20',
        minPrice: '12.00',
        fragileFee: '4.00',
        isActive: false,
      },
    ]);

    const response = await getTariffs(app, manager).expect(HttpStatus.OK);

    expect(response.body).toEqual([
      {
        id: expect.any(Number),
        name: 'Alpha tariff',
        pricePerKm: 1.85,
        pricePerKg: 0.9,
        minPrice: 9.5,
        fragileFee: 3.25,
      },
      {
        id: 1,
        name: TEST_TARIFF.name,
        pricePerKm: 1,
        pricePerKg: 0.5,
        minPrice: 5,
        fragileFee: 2,
      },
    ]);
    expect(response.body.map((item: { name: string }) => item.name)).not.toContain(
      'Archive tariff',
    );
  });
});
