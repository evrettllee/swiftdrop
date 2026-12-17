import { z } from 'zod';
import { VEHICLE_TYPE } from './courier';

export const priceBreakdownSchema = z.object({
  distanceAmount: z.number(),
  weightAmount: z.number(),
  weightKg: z.number(),
  fragileAmount: z.number(),
  vehicleType: z.enum(VEHICLE_TYPE),
  transportMultiplier: z.number(),
  transportAmount: z.number(),
  minimumAdjustmentAmount: z.number(),
  demandAmount: z.number(),
});

export type PriceBreakdown = z.infer<typeof priceBreakdownSchema>;

export const priceEstimateSchema = z.object({
  price: z.number(),
  currency: z.string(),
  distanceKm: z.number(),
  estimatedMinutes: z.number(),
  coefficient: z.number(),
  breakdown: priceBreakdownSchema,
});

export type PriceEstimate = z.infer<typeof priceEstimateSchema>;

export type PackageParams = {
  weightKg: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  isFragile: boolean;
};
