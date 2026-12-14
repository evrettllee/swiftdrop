import type { PackageSpec } from '@/common/schemas/package-spec.schema';
import { calculatePrice, calculatePriceQuote } from './pricing.calculator';
import type { PriceBreakdown, PriceInput, TariffRates } from '../types/pricing.types';

const BASE_RATES: TariffRates = { pricePerKm: 1, pricePerKg: 0.5, minPrice: 5, fragileFee: 2 };

const BASE_SPEC: PackageSpec = {
  weightKg: 2.5,
  lengthCm: 30,
  widthCm: 20,
  heightCm: 10,
  isFragile: false,
};

function quoteOf(overrides: Partial<PriceInput> = {}) {
  const input: PriceInput = {
    distanceKm: 7.98,
    spec: BASE_SPEC,
    vehicleType: 'foot',
    rates: BASE_RATES,
    coefficient: 1,
    ...overrides,
  };

  return { input, ...calculatePriceQuote(input) };
}

function sumBreakdownMinorUnits(breakdown: PriceBreakdown): number {
  return Math.round(
    (breakdown.distanceAmount +
      breakdown.weightAmount +
      breakdown.fragileAmount +
      breakdown.transportAmount +
      breakdown.minimumAdjustmentAmount +
      breakdown.demandAmount) *
      100,
  );
}

describe('calculatePriceQuote', () => {
  it('should compute exact non-surcharge breakdown for standard delivery', () => {
    const { input, price, breakdown } = quoteOf();

    expect(price).toBe(calculatePrice(input));
    expect(breakdown).toEqual({
      distanceAmount: 7.98,
      weightAmount: 1.25,
      weightKg: 2.5,
      fragileAmount: 0,
      vehicleType: 'foot',
      transportMultiplier: 1,
      transportAmount: 0,
      minimumAdjustmentAmount: 0,
      demandAmount: 0,
    });
    expect(sumBreakdownMinorUnits(breakdown)).toBe(Math.round(price * 100));
  });

  it('should handle fragile, scooter, car, and truck multipliers without kopeck drift', () => {
    const fragile = quoteOf({ spec: { ...BASE_SPEC, isFragile: true } });
    expect(fragile.price).toBe(11.23);
    expect(fragile.breakdown.fragileAmount).toBe(2);
    expect(sumBreakdownMinorUnits(fragile.breakdown)).toBe(1123);

    const scooter = quoteOf({
      distanceKm: 10,
      spec: { ...BASE_SPEC, weightKg: 8, isFragile: true },
      vehicleType: 'scooter',
    });
    expect(scooter.price).toBe(calculatePrice(scooter.input));
    expect(scooter.breakdown.transportMultiplier).toBe(1.1);
    expect(scooter.breakdown.fragileAmount).toBe(2);
    expect(scooter.breakdown.transportAmount).toBe(1.6);
    expect(sumBreakdownMinorUnits(scooter.breakdown)).toBe(Math.round(scooter.price * 100));

    const car = quoteOf({
      distanceKm: 7.98,
      spec: { ...BASE_SPEC, weightKg: 20 },
      vehicleType: 'car',
    });
    expect(car.price).toBe(23.37);
    expect(car.breakdown).toMatchObject({
      distanceAmount: 7.98,
      weightAmount: 10,
      weightKg: 20,
      vehicleType: 'car',
      transportMultiplier: 1.3,
      transportAmount: 5.39,
      minimumAdjustmentAmount: 0,
      demandAmount: 0,
    });
    expect(sumBreakdownMinorUnits(car.breakdown)).toBe(2337);

    const truck = quoteOf({
      distanceKm: 7.98,
      spec: { ...BASE_SPEC, weightKg: 100 },
      vehicleType: 'truck',
    });
    expect(truck.price).toBe(115.96);
    expect(truck.breakdown.transportMultiplier).toBe(2);
    expect(truck.breakdown.transportAmount).toBe(57.98);
    expect(sumBreakdownMinorUnits(truck.breakdown)).toBe(11596);
  });

  it('should reconcile minimum price, demand coefficient, fractional values, and zero-subtotal cases', () => {
    const minimum = quoteOf({ distanceKm: 1, spec: { ...BASE_SPEC, weightKg: 0.5 } });
    expect(minimum.price).toBe(5);
    expect(minimum.breakdown).toMatchObject({
      distanceAmount: 1,
      weightAmount: 0.25,
      minimumAdjustmentAmount: 3.75,
      demandAmount: 0,
    });
    expect(sumBreakdownMinorUnits(minimum.breakdown)).toBe(500);

    const minimumWithDemand = quoteOf({
      distanceKm: 1,
      spec: { ...BASE_SPEC, weightKg: 0.5 },
      coefficient: 1.2,
    });
    expect(minimumWithDemand.price).toBe(6);
    expect(minimumWithDemand.breakdown.minimumAdjustmentAmount).toBe(3.75);
    expect(minimumWithDemand.breakdown.demandAmount).toBe(1);
    expect(sumBreakdownMinorUnits(minimumWithDemand.breakdown)).toBe(600);

    const halfCent = quoteOf({
      distanceKm: 9.225,
      spec: { ...BASE_SPEC, weightKg: 0.35 },
      rates: { pricePerKm: 1.01, pricePerKg: 0.77, minPrice: 3, fragileFee: 0 },
      vehicleType: 'car',
      coefficient: 1.15,
    });
    expect(halfCent.price).toBe(calculatePrice(halfCent.input));
    expect(sumBreakdownMinorUnits(halfCent.breakdown)).toBe(Math.round(halfCent.price * 100));

    const zeroSubtotalCar = quoteOf({
      distanceKm: 0,
      spec: { ...BASE_SPEC, weightKg: 15 },
      rates: { pricePerKm: 1, pricePerKg: 0, minPrice: 5, fragileFee: 0 },
      vehicleType: 'car',
    });
    expect(zeroSubtotalCar.price).toBe(5);
    expect(zeroSubtotalCar.breakdown.transportAmount).toBe(0);
    expect(zeroSubtotalCar.breakdown.minimumAdjustmentAmount).toBe(5);
    expect(sumBreakdownMinorUnits(zeroSubtotalCar.breakdown)).toBe(500);
  });
});
