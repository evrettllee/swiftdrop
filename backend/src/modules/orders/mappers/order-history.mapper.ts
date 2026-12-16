import {
  MODERATION_EXPIRATION_REASON,
  PAID_ORDER_EXPIRATION_REASON,
} from '@/common/constants/orders.constants';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { ORDER_CANCELLED_BY } from '../constants/orders.constants';
import type { OrderCancelledBy, OrderHistoryRow, OrderHistoryView } from '../types/orders.types';

function findCancellation(rows: readonly OrderHistoryRow[]): OrderHistoryRow | undefined {
  return rows.findLast((row) => row.status === ORDER_STATUS.CANCELLED);
}

function findRejection(rows: readonly OrderHistoryRow[]): OrderHistoryRow | undefined {
  return rows.findLast((row) => row.status === ORDER_STATUS.REJECTED);
}

function toCancelledBy(
  cancellation: OrderHistoryRow | undefined,
  clientId: number,
): OrderCancelledBy | null {
  if (!cancellation) {
    return null;
  }

  if (cancellation.changedBy === null) {
    return ORDER_CANCELLED_BY.SYSTEM;
  }

  return cancellation.changedBy === clientId ? ORDER_CANCELLED_BY.CLIENT : ORDER_CANCELLED_BY.STAFF;
}

function visibleCancelReason(
  cancelledBy: OrderCancelledBy | null,
  cancellation: OrderHistoryRow | undefined,
): string | null {
  if (cancelledBy === ORDER_CANCELLED_BY.STAFF) {
    return cancellation?.comment ?? null;
  }

  if (
    cancelledBy === ORDER_CANCELLED_BY.SYSTEM &&
    (cancellation?.comment === PAID_ORDER_EXPIRATION_REASON ||
      cancellation?.comment === MODERATION_EXPIRATION_REASON)
  ) {
    return cancellation.comment;
  }

  return null;
}

export function toOrderHistory(
  rows: readonly OrderHistoryRow[],
  clientId: number,
): OrderHistoryView {
  const cancellation = findCancellation(rows);
  const cancelledBy = toCancelledBy(cancellation, clientId);
  const rejection = findRejection(rows);

  return {
    history: rows.map(({ status, changedAt }) => ({ status, changedAt })),
    cancelledBy,
    cancelReason: visibleCancelReason(cancelledBy, cancellation),
    rejectionReason: rejection?.comment ?? null,
  };
}
