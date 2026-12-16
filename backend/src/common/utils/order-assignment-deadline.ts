import {
  AUTO_SEARCH_TIMEOUT_MS,
  MANUAL_ASSIGNMENT_DEADLINE_MS,
  MODERATION_DEADLINE_MS,
  PAYMENT_DEADLINE_MS,
} from '@/common/constants/orders.constants';
import { ORDER_STATUS, type OrderStatus } from '@/common/enums/order-status.enum';

export function hasElapsedSince(
  anchor: Date | null | undefined,
  now: Date,
  durationMs: number,
): boolean {
  return anchor != null && now.getTime() - anchor.getTime() >= durationMs;
}

export function isPaymentExpired(createdAt: Date | null | undefined, now: Date): boolean {
  return hasElapsedSince(createdAt, now, PAYMENT_DEADLINE_MS);
}

export function isModerationExpired(paidAt: Date | null | undefined, now: Date): boolean {
  return paidAt == null || hasElapsedSince(paidAt, now, MODERATION_DEADLINE_MS);
}

export function isAutoSearchExpired(
  paidAt: Date | null | undefined,
  confirmedAt: Date | null | undefined,
  now: Date,
): boolean {
  if (isManualAssignmentExpired(paidAt, now)) {
    return true;
  }

  return hasElapsedSince(confirmedAt, now, AUTO_SEARCH_TIMEOUT_MS);
}

export function isManualAssignmentExpired(paidAt: Date | null | undefined, now: Date): boolean {
  return hasElapsedSince(paidAt, now, MANUAL_ASSIGNMENT_DEADLINE_MS);
}

function addWindow(anchor: Date | null | undefined, durationMs: number): Date | null {
  return anchor == null ? null : new Date(anchor.getTime() + durationMs);
}

export function activeModerationExpiresAt(
  status: OrderStatus,
  paidAt: Date | null | undefined,
): Date | null {
  return status === ORDER_STATUS.AWAITING_CONFIRMATION
    ? addWindow(paidAt, MODERATION_DEADLINE_MS)
    : null;
}

export function activeAutoSearchEndsAt(
  status: OrderStatus,
  paidAt: Date | null | undefined,
  confirmedAt: Date | null | undefined,
): Date | null {
  if (status !== ORDER_STATUS.CONFIRMED) {
    return null;
  }

  const fromConfirmed = addWindow(confirmedAt, AUTO_SEARCH_TIMEOUT_MS);
  const overall = addWindow(paidAt, MANUAL_ASSIGNMENT_DEADLINE_MS);

  if (fromConfirmed === null) {
    return overall;
  }

  if (overall === null) {
    return fromConfirmed;
  }

  return fromConfirmed.getTime() <= overall.getTime() ? fromConfirmed : overall;
}

export function activeAssignmentExpiresAt(
  status: OrderStatus,
  paidAt: Date | null | undefined,
): Date | null {
  return status === ORDER_STATUS.CONFIRMED || status === ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT
    ? addWindow(paidAt, MANUAL_ASSIGNMENT_DEADLINE_MS)
    : null;
}
