import {
  AUTO_SEARCH_TIMEOUT_MS,
  MANUAL_ASSIGNMENT_DEADLINE_MS,
} from '@/common/constants/orders.constants';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import {
  activeAssignmentExpiresAt,
  activeAutoSearchEndsAt,
  isAutoSearchExpired,
  isManualAssignmentExpired,
} from './order-assignment-deadline';

const PAID_AT = new Date('2026-10-30T10:00:00.000Z');

describe('order-assignment-deadline', () => {
  it('should treat null paidAt as not expired', () => {
    const farLater = new Date(PAID_AT.getTime() + MANUAL_ASSIGNMENT_DEADLINE_MS * 10);

    expect(isAutoSearchExpired(null, farLater)).toBe(false);
    expect(isManualAssignmentExpired(null, farLater)).toBe(false);
  });

  it('should detect auto-search expiration strictly at and after 10 minutes', () => {
    const justBefore = new Date(PAID_AT.getTime() + AUTO_SEARCH_TIMEOUT_MS - 1);
    const exact = new Date(PAID_AT.getTime() + AUTO_SEARCH_TIMEOUT_MS);

    expect(isAutoSearchExpired(PAID_AT, justBefore)).toBe(false);
    expect(isAutoSearchExpired(PAID_AT, exact)).toBe(true);
  });

  it('should detect manual assignment expiration strictly at and after 20 minutes', () => {
    const justBefore = new Date(PAID_AT.getTime() + MANUAL_ASSIGNMENT_DEADLINE_MS - 1);
    const exact = new Date(PAID_AT.getTime() + MANUAL_ASSIGNMENT_DEADLINE_MS);

    expect(isManualAssignmentExpired(PAID_AT, justBefore)).toBe(false);
    expect(isManualAssignmentExpired(PAID_AT, exact)).toBe(true);
  });

  it('should compute active deadlines from paidAt only for matching statuses', () => {
    const autoEnd = new Date(PAID_AT.getTime() + AUTO_SEARCH_TIMEOUT_MS);
    const manualEnd = new Date(PAID_AT.getTime() + MANUAL_ASSIGNMENT_DEADLINE_MS);

    expect(activeAutoSearchEndsAt(ORDER_STATUS.CONFIRMED, PAID_AT)).toEqual(autoEnd);
    expect(activeAutoSearchEndsAt(ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT, PAID_AT)).toBeNull();
    expect(activeAutoSearchEndsAt(ORDER_STATUS.CONFIRMED, null)).toBeNull();

    expect(activeAssignmentExpiresAt(ORDER_STATUS.CONFIRMED, PAID_AT)).toEqual(manualEnd);
    expect(activeAssignmentExpiresAt(ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT, PAID_AT)).toEqual(
      manualEnd,
    );
    expect(activeAssignmentExpiresAt(ORDER_STATUS.COURIER_ASSIGNED, PAID_AT)).toBeNull();
    expect(activeAssignmentExpiresAt(ORDER_STATUS.CANCELLED, PAID_AT)).toBeNull();
    expect(activeAssignmentExpiresAt(ORDER_STATUS.CONFIRMED, null)).toBeNull();
  });
});
