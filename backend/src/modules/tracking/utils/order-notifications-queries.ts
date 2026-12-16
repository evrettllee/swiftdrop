import type { OrderTransaction } from '@/common/database/order-status-transition';
import {
  MODERATION_EXPIRATION_REASON,
  PAID_ORDER_EXPIRATION_REASON,
} from '@/common/constants/orders.constants';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import { desc, inArray } from 'drizzle-orm';
import type { Transaction } from '@/database/database.module';
import { courierProfiles, orderStatusHistory, orders } from '@/database/schema';
import { findActiveUserIdsByRole } from '@/modules/notifications/utils/notifications-queries';
import type { OrderNotificationLookup } from './order-notifications-builder';

export type OrderHistoryEntry = {
  statusHistoryId: number;
  changedBy: number | null;
  comment: string | null;
};

export function collectCourierProfileIds(
  orderTx: OrderTransaction,
  restartedCourierByOrderId: ReadonlyMap<number, number | null>,
): number[] {
  const ids = new Set<number>();

  for (const change of orderTx.statusChanges) {
    if (change.courierId !== null) {
      ids.add(change.courierId);
    }
  }
  for (const change of orderTx.courierChanges) {
    if (change.courierId !== null) {
      ids.add(change.courierId);
    }
    if (change.previousCourierId !== null) {
      ids.add(change.previousCourierId);
    }
  }
  for (const courierId of restartedCourierByOrderId.values()) {
    if (courierId !== null) {
      ids.add(courierId);
    }
  }

  return [...ids];
}

export async function loadHistoryByOrderId(
  tx: Transaction,
  orderTx: OrderTransaction,
): Promise<Map<number, OrderHistoryEntry[]>> {
  const counts = new Map<number, number>();

  for (const change of orderTx.statusChanges) {
    counts.set(change.orderId, (counts.get(change.orderId) ?? 0) + 1);
  }
  for (const change of orderTx.courierChanges) {
    counts.set(change.orderId, (counts.get(change.orderId) ?? 0) + 1);
  }

  const orderIds = [...counts.keys()];
  const result = new Map<number, OrderHistoryEntry[]>();

  if (orderIds.length === 0) {
    return result;
  }

  const rows = await tx
    .select({
      statusHistoryId: orderStatusHistory.statusHistoryId,
      orderId: orderStatusHistory.orderId,
      changedBy: orderStatusHistory.changedBy,
      comment: orderStatusHistory.comment,
    })
    .from(orderStatusHistory)
    .where(inArray(orderStatusHistory.orderId, orderIds))
    .orderBy(desc(orderStatusHistory.statusHistoryId));

  for (const row of rows) {
    const needed = counts.get(row.orderId) ?? 0;
    const list = result.get(row.orderId) ?? [];

    if (list.length < needed) {
      list.push({
        statusHistoryId: row.statusHistoryId,
        changedBy: row.changedBy,
        comment: row.comment,
      });
      result.set(row.orderId, list);
    }
  }
  for (const list of result.values()) {
    list.reverse();
  }

  return result;
}

function isExpirationReason(comment: string | null): boolean {
  return comment === PAID_ORDER_EXPIRATION_REASON || comment === MODERATION_EXPIRATION_REASON;
}

function hasSystemExpirationCancellation(
  orderTx: OrderTransaction,
  historyByOrderId: ReadonlyMap<number, readonly OrderHistoryEntry[]>,
): boolean {
  return orderTx.statusChanges.some(
    (change) =>
      change.status === ORDER_STATUS.CANCELLED &&
      (historyByOrderId.get(change.orderId) ?? []).some(
        (entry) => entry.changedBy === null && isExpirationReason(entry.comment),
      ),
  );
}

export async function buildOrderNotificationLookup(
  orderTx: OrderTransaction,
  orderIds: readonly number[],
  restartedCourierByOrderId: ReadonlyMap<number, number | null>,
  historyByOrderId: ReadonlyMap<number, readonly OrderHistoryEntry[]> = new Map(),
): Promise<OrderNotificationLookup> {
  const orderRows = await orderTx.tx
    .select({ orderId: orders.orderId, clientId: orders.clientId })
    .from(orders)
    .where(inArray(orders.orderId, [...orderIds]));
  const courierProfileIds = collectCourierProfileIds(orderTx, restartedCourierByOrderId);
  const courierRows =
    courierProfileIds.length > 0
      ? await orderTx.tx
          .select({
            courierProfileId: courierProfiles.courierProfileId,
            userId: courierProfiles.userId,
          })
          .from(courierProfiles)
          .where(inArray(courierProfiles.courierProfileId, courierProfileIds))
      : [];
  const needsManagers =
    orderTx.statusChanges.some(
      (change) =>
        change.status === ORDER_STATUS.AWAITING_CONFIRMATION ||
        change.status === ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT,
    ) || hasSystemExpirationCancellation(orderTx, historyByOrderId);
  const managerUserIds = needsManagers
    ? await findActiveUserIdsByRole(orderTx.tx, ROLE.MANAGER)
    : [];

  return {
    clientByOrderId: new Map(orderRows.map((row) => [row.orderId, row.clientId])),
    courierUsersByProfileId: new Map(courierRows.map((row) => [row.courierProfileId, row.userId])),
    managerUserIds,
    restartedCourierByOrderId,
  };
}
