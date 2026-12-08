import { eq, type SQL } from 'drizzle-orm';
import type { CourierRatingSummary } from '@/common/database/courier-ratings';
import { ADMIN_ACTION } from '@/common/enums/admin-action.enum';
import { ROLE } from '@/common/enums/role.enum';
import { orders } from '@/database/schema';
import { parseActionDetails } from '../schemas/admin-action-details.schema';
import type {
  AdminUserCard,
  AdminUserCourier,
  AdminUserHistoryEntry,
  AdminUserOrders,
  PersonName,
} from '../types/admin-users.types';
import type { findCardUser, findHistory, findLatestAction } from '../utils/admin-user-card-queries';

export type CardUser = NonNullable<Awaited<ReturnType<typeof findCardUser>>>;
export type ActionRow = NonNullable<Awaited<ReturnType<typeof findLatestAction>>>;
export type HistoryRow = Awaited<ReturnType<typeof findHistory>>[number];

export const EMPTY_ORDERS: AdminUserOrders = { total: 0, delivered: 0, cancelled: 0, recent: [] };

export function personOf(row: PersonName): PersonName {
  return { firstName: row.firstName, lastName: row.lastName };
}

export function blockOf(row: ActionRow | null): AdminUserCard['block'] {
  if (!row) {
    return null;
  }

  const details = parseActionDetails(ADMIN_ACTION.USER_BLOCKED, row.details);

  return {
    reason: 'reason' in details ? details.reason : null,
    at: row.at,
    by: personOf(row),
  };
}

export function courierOf(
  user: CardUser,
  stats: AdminUserOrders,
  activeOrderId: number | null,
  rating: CourierRatingSummary,
): AdminUserCourier {
  return {
    vehicleType: user.vehicleType,
    deliveredCount: stats.delivered,
    cancelledCount: stats.cancelled,
    isAvailable: user.isAvailable ?? false,
    activeOrderId,
    ratingAverage: rating.ratingAverage,
    ratingCount: rating.ratingCount,
  };
}

export function historyEntryOf(row: HistoryRow): AdminUserHistoryEntry {
  return {
    action: row.action,
    at: row.at,
    actor: personOf(row),
    details: parseActionDetails(row.action, row.details),
  };
}

export function orderOwner(user: CardUser): SQL | null {
  if (user.roleName === ROLE.CLIENT) {
    return eq(orders.clientId, user.userId);
  }

  return user.roleName === ROLE.COURIER && user.courierProfileId !== null
    ? eq(orders.courierId, user.courierProfileId)
    : null;
}
