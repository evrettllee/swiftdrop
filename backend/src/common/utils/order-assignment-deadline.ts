import {
  AUTO_SEARCH_TIMEOUT_MS,
  MANUAL_ASSIGNMENT_DEADLINE_MS,
} from '@/common/constants/orders.constants';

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
