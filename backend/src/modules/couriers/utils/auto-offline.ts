import { and, asc, eq, gt, lte, notExists, sql } from 'drizzle-orm';
import { courierActiveOrder } from '@/common/database/courier-active-order';
import type { Transaction } from '@/database/database.module';
import { courierProfiles, orders } from '@/database/schema';
import { COURIER_AUTO_OFFLINE_BATCH_SIZE } from '../constants/couriers.constants';

export type AutoOfflineCandidateState = {
  isAvailable: boolean;
  locationUpdatedAt: Date | null;
  availableSince: Date | null;
  updatedAt: Date;
};

export function resolveCourierActivityAt(state: AutoOfflineCandidateState): Date {
  if (state.locationUpdatedAt !== null && state.availableSince !== null) {
    return state.locationUpdatedAt.getTime() >= state.availableSince.getTime()
      ? state.locationUpdatedAt
      : state.availableSince;
  }

  return state.locationUpdatedAt ?? state.availableSince ?? state.updatedAt;
}

export function isCourierAutoOfflineEligible(
  state: AutoOfflineCandidateState,
  cutoff: Date,
  activeOrderId: number | null,
): boolean {
  if (!state.isAvailable || activeOrderId !== null) {
    return false;
  }

  return resolveCourierActivityAt(state).getTime() <= cutoff.getTime();
}

export async function findAutoOfflineCandidateIds(
  tx: Transaction,
  cutoff: Date,
  afterCourierId: number,
): Promise<number[]> {
  const activityAt = sql<Date>`case
    when ${courierProfiles.locationUpdatedAt} is not null and ${courierProfiles.availableSince} is not null
      then greatest(${courierProfiles.locationUpdatedAt}, ${courierProfiles.availableSince})
    else coalesce(${courierProfiles.locationUpdatedAt}, ${courierProfiles.availableSince}, ${courierProfiles.updatedAt})
  end`;
  const selected = await tx
    .select({ courierProfileId: courierProfiles.courierProfileId })
    .from(courierProfiles)
    .where(
      and(
        eq(courierProfiles.isAvailable, true),
        gt(courierProfiles.courierProfileId, afterCourierId),
        lte(activityAt, cutoff),
        notExists(
          tx
            .select({ orderId: orders.orderId })
            .from(orders)
            .where(courierActiveOrder(courierProfiles.courierProfileId)),
        ),
      ),
    )
    .orderBy(asc(courierProfiles.courierProfileId))
    .limit(COURIER_AUTO_OFFLINE_BATCH_SIZE);

  return selected.map((row) => row.courierProfileId);
}
