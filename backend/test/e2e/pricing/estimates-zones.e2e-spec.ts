import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { serviceZones, tariffs } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { createTestApp } from '@test/support/app';
import { MINSK_PICKUP, ROUTE } from '@test/support/fixtures';
import { WEST_POINT, WEST_POLYGON } from '@test/support/manager-zones';
import { postEstimate, validEstimate, resetServiceArea } from '@test/support/pricing';

const CLOSED_WEST_POLYGON = [[...WEST_POLYGON[0], WEST_POLYGON[0][0]]];

describe('Pricing zone selection (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  const getRoute = jest.fn();

  beforeAll(async () => {
    app = await createTestApp([{ token: OsrmService, useValue: { getRoute } }]);
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    getRoute.mockResolvedValue(ROUTE);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should use the pickup zone tariff when crossing between Zone A and Zone B', async () => {
    const [westTariff] = await db
      .insert(tariffs)
      .values({
        name: 'Западный тариф',
        pricePerKm: '2.00',
        pricePerKg: '1.00',
        minPrice: '8.00',
        fragileFee: '4.00',
      })
      .returning({ tariffId: tariffs.tariffId });

    await db.insert(serviceZones).values({
      name: 'Запад',
      polygon: CLOSED_WEST_POLYGON,
      tariffId: westTariff.tariffId,
      priority: 0,
    });

    const aToB = await postEstimate(app, {
      ...validEstimate,
      pickup: MINSK_PICKUP,
      delivery: WEST_POINT,
    }).expect(HttpStatus.OK);
    const bToA = await postEstimate(app, {
      ...validEstimate,
      pickup: WEST_POINT,
      delivery: MINSK_PICKUP,
    }).expect(HttpStatus.OK);

    expect(aToB.body.price).toBe(9.23);
    expect(bToA.body.price).toBe(18.46);
  });

  it('should select the higher priority overlapping zone and use lower zoneId when priorities tie', async () => {
    const overlapPolygon = [
      [
        [27.5, 53.88],
        [27.6, 53.88],
        [27.6, 53.92],
        [27.5, 53.92],
        [27.5, 53.88],
      ],
    ];
    const [priorityTariff] = await db
      .insert(tariffs)
      .values({
        name: 'Приоритетный',
        pricePerKm: '3.00',
        pricePerKg: '1.00',
        minPrice: '10.00',
        fragileFee: '2.00',
      })
      .returning({ tariffId: tariffs.tariffId });

    await db.insert(serviceZones).values({
      name: 'Центр равный',
      polygon: overlapPolygon,
      tariffId: priorityTariff.tariffId,
      priority: 0,
    });

    const equalTie = await postEstimate(app, {
      ...validEstimate,
      pickup: MINSK_PICKUP,
      delivery: MINSK_PICKUP,
    }).expect(HttpStatus.OK);
    expect(equalTie.body.price).toBe(9.23);

    await db.insert(serviceZones).values({
      name: 'Высокий приоритет',
      polygon: overlapPolygon,
      tariffId: priorityTariff.tariffId,
      priority: 10,
    });

    const higherWins = await postEstimate(app, {
      ...validEstimate,
      pickup: MINSK_PICKUP,
      delivery: MINSK_PICKUP,
    }).expect(HttpStatus.OK);
    expect(higherWins.body.price).toBe(26.44);
  });
});
