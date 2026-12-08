import type { CourierRatingSummary } from '@/common/database/courier-ratings';
import type { CourierMe, CourierProfileRow, CourierVehicle } from '../types/couriers.types';

export function toCourierVehicle(vehicle: CourierVehicle): CourierVehicle {
  return {
    type: vehicle.type,
    brand: vehicle.brand,
    model: vehicle.model,
    licensePlate: vehicle.licensePlate,
  };
}

export function toCourierMe(
  row: CourierProfileRow,
  activeOrderId: number | null,
  rating: CourierRatingSummary,
): CourierMe {
  const vehicle =
    row.vehicleType === null
      ? null
      : toCourierVehicle({
          type: row.vehicleType,
          brand: row.brand,
          model: row.model,
          licensePlate: row.licensePlate,
        });

  return {
    isAvailable: row.isAvailable,
    vehicle,
    activeOrderId,
    ratingAverage: rating.ratingAverage,
    ratingCount: rating.ratingCount,
    autoOfflineAt: row.autoOfflineAt ? row.autoOfflineAt.toISOString() : null,
  };
}
