import { eq } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { canVehicleCarry } from '@/common/utils/vehicle-fit';
import type { Transaction } from '@/database/database.module';
import { packages, vehicles } from '@/database/schema';

export async function courierVehicleFitsOrder(
  tx: Transaction,
  orderId: number,
  courierProfileId: number,
): Promise<boolean> {
  const [parcel] = await tx
    .select({
      weightKg: packages.weight,
      lengthCm: packages.length,
      widthCm: packages.width,
      heightCm: packages.height,
      isFragile: packages.isFragile,
    })
    .from(packages)
    .where(eq(packages.orderId, orderId))
    .limit(SINGLE_ROW_LIMIT);

  const [vehicle] = await tx
    .select({ type: vehicles.type })
    .from(vehicles)
    .where(eq(vehicles.courierProfileId, courierProfileId))
    .limit(SINGLE_ROW_LIMIT);

  if (!parcel || !vehicle) {
    return false;
  }

  return canVehicleCarry(vehicle.type, parcel);
}
