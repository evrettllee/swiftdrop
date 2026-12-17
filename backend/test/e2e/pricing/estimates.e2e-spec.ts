import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { createTestApp } from '@test/support/app';
import { MINSK_PICKUP, SMALL_PACKAGE, VALID_ORDER_PRICE } from '@test/support/fixtures';
import { postEstimate, validEstimate, resetServiceArea } from '@test/support/pricing';

describe('Pricing (e2e)', () => {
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

  describe('estimates', () => {
    it('should return the estimate with breakdown without auth when inside a zone', async () => {
      const response = await postEstimate(app, validEstimate).expect(HttpStatus.OK);

      expect(response.body).toEqual({
        price: VALID_ORDER_PRICE,
        currency: 'BYN',
        distanceKm: 7.98,
        estimatedMinutes: 22,
        coefficient: 1,
        breakdown: {
          distanceAmount: 7.98,
          weightAmount: 1.25,
          weightKg: 2.5,
          fragileAmount: 0,
          vehicleType: 'foot',
          transportMultiplier: 1,
          transportAmount: 0,
          minimumAdjustmentAmount: 0,
          demandAmount: 0,
        },
      });
    });

    it('should return fragile fee and minimum adjustment in the breakdown', async () => {
      const fragile = await postEstimate(app, {
        ...validEstimate,
        package: { ...SMALL_PACKAGE, isFragile: true },
      }).expect(HttpStatus.OK);

      expect(fragile.body.price).toBe(11.23);
      expect(fragile.body.breakdown).toMatchObject({
        fragileAmount: 2,
        vehicleType: 'foot',
        transportAmount: 0,
        minimumAdjustmentAmount: 0,
      });

      getRoute.mockResolvedValue({ distanceKm: 1, durationSec: 120 });
      const minimum = await postEstimate(app, {
        ...validEstimate,
        package: { ...SMALL_PACKAGE, weightKg: 0.5 },
      }).expect(HttpStatus.OK);

      expect(minimum.body.price).toBe(5);
      expect(minimum.body.breakdown).toMatchObject({
        distanceAmount: 1,
        weightAmount: 0.25,
        minimumAdjustmentAmount: 3.75,
      });
    });

    it('should apply scooter, car, and truck multipliers in the breakdown', async () => {
      const scooter = await postEstimate(app, {
        ...validEstimate,
        package: { ...SMALL_PACKAGE, weightKg: 8 },
      }).expect(HttpStatus.OK);

      expect(scooter.body.breakdown).toMatchObject({
        vehicleType: 'scooter',
        transportMultiplier: 1.1,
      });
      expect(scooter.body.price).toBe(13.18);

      const car = await postEstimate(app, {
        ...validEstimate,
        package: { ...SMALL_PACKAGE, weightKg: 20 },
      }).expect(HttpStatus.OK);

      expect(car.body.price).toBe(23.37);
      expect(car.body.breakdown).toMatchObject({
        distanceAmount: 7.98,
        weightAmount: 10,
        vehicleType: 'car',
        transportMultiplier: 1.3,
        transportAmount: 5.39,
      });

      const truck = await postEstimate(app, {
        ...validEstimate,
        package: { weightKg: 100, lengthCm: 90, widthCm: 50, heightCm: 40, isFragile: false },
      }).expect(HttpStatus.OK);

      expect(truck.body.price).toBe(115.96);
      expect(truck.body.breakdown).toMatchObject({
        vehicleType: 'truck',
        transportMultiplier: 2,
        transportAmount: 57.98,
      });
      expect(MINSK_PICKUP).toBeDefined();
    });
  });
});
