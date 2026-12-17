import { expect, test } from '@playwright/test';
import { PRICE_TEXTS } from '../config/texts';
import { buildPriceBreakdownRows } from './breakdown-rows';
import type { PriceEstimate } from '../../../shared/api';

function buildEstimate(
  overrides: Partial<PriceEstimate> = {},
  breakdownOverrides: Partial<PriceEstimate['breakdown']> = {},
): PriceEstimate {
  return {
    price: 9.23,
    currency: 'BYN',
    distanceKm: 7.98,
    estimatedMinutes: 22,
    coefficient: 1,
    ...overrides,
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
      ...breakdownOverrides,
    },
  };
}

test('should include only distance and weight rows when no surcharges apply', () => {
  expect(buildPriceBreakdownRows(buildEstimate())).toEqual([
    { label: 'Расстояние · 7,98 км', value: '7,98 BYN' },
    { label: 'Вес · 2,5 кг', value: '1,25 BYN' },
  ]);
});

test('should include fragile, transport, minimum adjustment, and demand rows only when positive', () => {
  const car = buildPriceBreakdownRows(
    buildEstimate(
      { price: 23.37 },
      {
        weightAmount: 10,
        weightKg: 20,
        vehicleType: 'car',
        transportMultiplier: 1.3,
        transportAmount: 5.39,
      },
    ),
  );
  expect(car).toEqual([
    { label: 'Расстояние · 7,98 км', value: '7,98 BYN' },
    { label: 'Вес · 20 кг', value: '10,00 BYN' },
    { label: 'Легковой · ×1,3', value: '5,39 BYN' },
  ]);

  const combined = buildPriceBreakdownRows(
    buildEstimate(
      { price: 11.4, distanceKm: 1, coefficient: 1.2 },
      {
        distanceAmount: 1,
        weightAmount: 0.25,
        weightKg: 0.5,
        fragileAmount: 2,
        vehicleType: 'scooter',
        transportMultiplier: 1.1,
        transportAmount: 0.33,
        minimumAdjustmentAmount: 5.92,
        demandAmount: 1.9,
      },
    ),
  );
  expect(combined).toEqual([
    { label: 'Расстояние · 1 км', value: '1,00 BYN' },
    { label: 'Вес · 0,5 кг', value: '0,25 BYN' },
    { label: PRICE_TEXTS.FRAGILE, value: '2,00 BYN' },
    { label: 'Самокат · ×1,1', value: '0,33 BYN' },
    { label: PRICE_TEXTS.MINIMUM_ADJUSTMENT, value: '5,92 BYN' },
    { label: 'Повышенный спрос · ×1,2', value: '1,90 BYN' },
  ]);
});

test('should omit transport row when transport multiplier does not increase price', () => {
  const zeroTransport = buildPriceBreakdownRows(
    buildEstimate(
      { price: 5, distanceKm: 0 },
      {
        distanceAmount: 0,
        weightAmount: 0,
        weightKg: 15,
        vehicleType: 'car',
        transportMultiplier: 1.3,
        transportAmount: 0,
        minimumAdjustmentAmount: 5,
      },
    ),
  );
  expect(zeroTransport).toEqual([
    { label: 'Расстояние · 0 км', value: '0,00 BYN' },
    { label: 'Вес · 15 кг', value: '0,00 BYN' },
    { label: PRICE_TEXTS.MINIMUM_ADJUSTMENT, value: '5,00 BYN' },
  ]);
});
