import { MINOR_UNITS_PER_MAJOR } from '@/common/constants/money.constants';
import {
  CLASS_MULTIPLIERS,
  COEFFICIENT_MAX,
  COEFFICIENT_MIN,
  MONEY_PRECISION_DIGITS,
} from '../constants/pricing.constants';
import type { PriceBreakdown, PriceInput } from '../types/pricing.types';

export function clampCoefficient(value: number): number {
  return Math.min(Math.max(value, COEFFICIENT_MIN), COEFFICIENT_MAX);
}

function roundToMinorUnits(value: number): number {
  const scaled = Number((value * MINOR_UNITS_PER_MAJOR).toPrecision(MONEY_PRECISION_DIGITS));

  return Math.round(scaled);
}

function toMajorUnits(minorUnits: number): number {
  return minorUnits / MINOR_UNITS_PER_MAJOR;
}

export function calculatePriceQuote(input: PriceInput): {
  price: number;
  breakdown: PriceBreakdown;
} {
  const { distanceKm, spec, vehicleType, rates, coefficient } = input;
  const transportMultiplier = CLASS_MULTIPLIERS[vehicleType];
  const appliedCoefficient = clampCoefficient(coefficient);

  const rawDistance = distanceKm * rates.pricePerKm;
  const rawDistanceAndWeight = rawDistance + spec.weightKg * rates.pricePerKg;
  const rawSubtotal = rawDistanceAndWeight + (spec.isFragile ? rates.fragileFee : 0);
  const rawTransportAdjusted = rawSubtotal * transportMultiplier;
  const rawMinimumAdjusted = Math.max(rates.minPrice, rawTransportAdjusted);
  const rawFinal = rawMinimumAdjusted * appliedCoefficient;

  const distanceCents = roundToMinorUnits(rawDistance);
  const weightEndCents = roundToMinorUnits(rawDistanceAndWeight);
  const fragileEndCents = spec.isFragile ? roundToMinorUnits(rawSubtotal) : weightEndCents;
  const transportEndCents =
    transportMultiplier > 1 ? roundToMinorUnits(rawTransportAdjusted) : fragileEndCents;
  const minimumEndCents =
    rawMinimumAdjusted > rawTransportAdjusted
      ? roundToMinorUnits(rawMinimumAdjusted)
      : transportEndCents;
  const finalCents = roundToMinorUnits(rawFinal);

  return {
    price: toMajorUnits(finalCents),
    breakdown: {
      distanceAmount: toMajorUnits(distanceCents),
      weightAmount: toMajorUnits(Math.max(0, weightEndCents - distanceCents)),
      weightKg: spec.weightKg,
      fragileAmount: toMajorUnits(Math.max(0, fragileEndCents - weightEndCents)),
      vehicleType,
      transportMultiplier,
      transportAmount: toMajorUnits(Math.max(0, transportEndCents - fragileEndCents)),
      minimumAdjustmentAmount: toMajorUnits(Math.max(0, minimumEndCents - transportEndCents)),
      demandAmount: toMajorUnits(Math.max(0, finalCents - minimumEndCents)),
    },
  };
}

export function calculatePrice(input: PriceInput): number {
  return calculatePriceQuote(input).price;
}
