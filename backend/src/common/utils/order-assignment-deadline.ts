import {
  AUTO_SEARCH_TIMEOUT_MS,
  MANUAL_ASSIGNMENT_DEADLINE_MS,
} from '@/common/constants/orders.constants';
import { ORDER_STATUS, type OrderStatus } from '@/common/enums/order-status.enum';

export function hasElapsedSince(
  anchor: Date | null | undefined,
  now: Date,
  durationMs: number,
): boolean {
  return anchor != null && now.getTime() - anchor.getTime() >= durationMs;
}

export function isAutoSearchExpired(paidAt: Date | null | undefined, now: Date): boolean {
  return hasElapsedSince(paidAt, now, AUTO_SEARCH_TIMEOUT_MS);
}

export function isManualAssignmentExpired(paidAt: Date | null | undefined, now: Date): boolean {
  return hasElapsedSince(paidAt, now, MANUAL_ASSIGNMENT_DEADLINE_MS);
}

function addWindow(anchor: Date | null | undefined, durationMs: number): Date | null {
  return anchor == null ? null : new Date(anchor.getTime() + durationMs);
}

export function activeAutoSearchEndsAt(
  status: OrderStatus,
  paidAt: Date | null | undefined,
): Date | null {
  return status === ORDER_STATUS.CONFIRMED ? addWindow(paidAt, AUTO_SEARCH_TIMEOUT_MS) : null;
}

export function activeAssignmentExpiresAt(
  status: OrderStatus,
  paidAt: Date | null | undefined,
): Date | null {
  return status === ORDER_STATUS.CONFIRMED || status === ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT
    ? addWindow(paidAt, MANUAL_ASSIGNMENT_DEADLINE_MS)
    : null;
}
