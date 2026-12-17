import type { VehicleType } from '@/common/enums/vehicle-type.enum';
import type { PackageSpec } from '@/common/schemas/package-spec.schema';

export type TariffRates = {
  pricePerKm: number;
  pricePerKg: number;
  minPrice: number;
  fragileFee: number;
};

export type PriceInput = {
  distanceKm: number;
  spec: PackageSpec;
  vehicleType: VehicleType;
  rates: TariffRates;
  coefficient: number;
};

export type PriceBreakdown = {
  distanceAmount: number;
  weightAmount: number;
  weightKg: number;
  fragileAmount: number;
  vehicleType: VehicleType;
  transportMultiplier: number;
  transportAmount: number;
  minimumAdjustmentAmount: number;
  demandAmount: number;
};

export type PriceEstimate = {
  price: number;
  currency: string;
  distanceKm: number;
  estimatedMinutes: number;
  coefficient: number;
  breakdown: PriceBreakdown;
};

export type PriceQuote = {
  estimate: PriceEstimate;
  tariffId: number;
  zoneId: number;
};
