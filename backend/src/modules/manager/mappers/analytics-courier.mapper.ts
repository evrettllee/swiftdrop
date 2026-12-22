import { ROLE } from '@/common/enums/role.enum';
import {
  buildManagerCourierAvatarUrl,
  eligibleAvatarUpdatedAt,
} from '@/modules/users/utils/avatar-url';
import type { AnalyticsCourier, AnalyticsCourierQueryRow } from '../types/manager-analytics.types';

function toTimestampDate(value: Date | string | null | undefined): Date | null {
  if (value === null || value === undefined) {
    return null;
  }

  const date = value instanceof Date ? value : new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

export function toAnalyticsCourier(row: AnalyticsCourierQueryRow): AnalyticsCourier {
  const avatarUpdatedAt = eligibleAvatarUpdatedAt(
    toTimestampDate(row.avatarUpdatedAt),
    row.isBlocked,
    toTimestampDate(row.deletedAt),
    row.roleName === ROLE.COURIER,
  );

  return {
    courierId: row.courierId,
    name: row.name,
    avatarUrl: buildManagerCourierAvatarUrl(row.courierId, avatarUpdatedAt),
    vehicleType: row.vehicleType,
    delivered: row.delivered,
    onTimePct: row.onTimePct,
    avgDeliveryMin: row.avgDeliveryMin,
    declinedOffers: row.declinedOffers,
    hoursOnline: row.hoursOnline,
    ratingAverage: row.ratingAverage,
    ratingCount: row.ratingCount,
  };
}
