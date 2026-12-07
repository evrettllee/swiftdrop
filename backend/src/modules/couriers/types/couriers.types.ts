import type { VehicleType } from '@/common/enums/vehicle-type.enum';

export type CourierVehicle = {
  type: VehicleType;
  brand: string | null;
  model: string | null;
  licensePlate: string | null;
};

// What the courier cabinet needs on opening.
export type CourierMe = {
  isAvailable: boolean;
  vehicle: CourierVehicle | null;
  activeOrderId: number | null;
  ratingAverage: number | null;
  ratingCount: number;
  autoOfflineAt: string | null;
};

// A profile held by its row lock for the rest of a transaction.
export type LockedProfile = {
  courierProfileId: number;
  isAvailable: boolean;
};

// A profile row joined with its vehicle: the vehicle columns are null when there is none.
export type CourierProfileRow = {
  courierProfileId: number;
  isAvailable: boolean;
  autoOfflineAt: Date | null;
  vehicleType: VehicleType | null;
  brand: string | null;
  model: string | null;
  licensePlate: string | null;
};

export type CourierShiftEvent = {
  courierProfileId: number;
  isAvailable: boolean;
  autoOfflineAt?: string;
};

export type TakeOffShiftOptions = {
  autoOfflineAt?: Date | null;
};

export type CourierAutoOfflineResult = {
  transitionedCount: number;
  courierProfileIds: number[];
};
