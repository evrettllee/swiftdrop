import {
  AUTO_SEARCH_TIMEOUT_MS,
  MANUAL_ASSIGNMENT_DEADLINE_MS,
  MODERATION_DEADLINE_MS,
  PAYMENT_DEADLINE_MS,
} from '@/common/constants/orders.constants';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import {
  activeAssignmentExpiresAt,
  activeAutoSearchEndsAt,
  activeModerationExpiresAt,
  isAutoSearchExpired,
  isManualAssignmentExpired,
  isModerationExpired,
  isPaymentExpired,
} from './order-assignment-deadline';

const CREATED_AT = new Date('2026-10-30T09:50:00.000Z');
const PAID_AT = new Date('2026-10-30T10:00:00.000Z');
const CONFIRMED_AT = new Date('2026-10-30T10:02:00.000Z');

describe('order-assignment-deadline', () => {
  it('should treat null paidAt as expired only for moderation', () => {
    const farLater = new Date(PAID_AT.getTime() + MANUAL_ASSIGNMENT_DEADLINE_MS * 10);

    expect(isModerationExpired(null, farLater)).toBe(true);
    expect(isAutoSearchExpired(null, null, farLater)).toBe(false);
    expect(isManualAssignmentExpired(null, farLater)).toBe(false);
  });

  it('should detect payment expiration strictly at and after 30 minutes', () => {
    const justBefore = new Date(CREATED_AT.getTime() + PAYMENT_DEADLINE_MS - 1);
    const exact = new Date(CREATED_AT.getTime() + PAYMENT_DEADLINE_MS);

    expect(isPaymentExpired(CREATED_AT, justBefore)).toBe(false);
    expect(isPaymentExpired(CREATED_AT, exact)).toBe(true);
  });

  it('should detect moderation expiration strictly at and after 5 minutes', () => {
    const justBefore = new Date(PAID_AT.getTime() + MODERATION_DEADLINE_MS - 1);
    const exact = new Date(PAID_AT.getTime() + MODERATION_DEADLINE_MS);

    expect(isModerationExpired(PAID_AT, justBefore)).toBe(false);
    expect(isModerationExpired(PAID_AT, exact)).toBe(true);
  });

  it('should detect auto-search expiration at confirmedAt + 10m and overall 20m cap', () => {
    const justBefore = new Date(CONFIRMED_AT.getTime() + AUTO_SEARCH_TIMEOUT_MS - 1);
    const exact = new Date(CONFIRMED_AT.getTime() + AUTO_SEARCH_TIMEOUT_MS);
    const lateConfirmed = new Date(PAID_AT.getTime() + 15 * 60_000);
    const atOverallCap = new Date(PAID_AT.getTime() + MANUAL_ASSIGNMENT_DEADLINE_MS);

    expect(isAutoSearchExpired(PAID_AT, CONFIRMED_AT, justBefore)).toBe(false);
    expect(isAutoSearchExpired(PAID_AT, CONFIRMED_AT, exact)).toBe(true);
    expect(isAutoSearchExpired(PAID_AT, lateConfirmed, atOverallCap)).toBe(true);
  });

  it('should detect manual assignment expiration strictly at and after 20 minutes', () => {
    const justBefore = new Date(PAID_AT.getTime() + MANUAL_ASSIGNMENT_DEADLINE_MS - 1);
    const exact = new Date(PAID_AT.getTime() + MANUAL_ASSIGNMENT_DEADLINE_MS);

    expect(isManualAssignmentExpired(PAID_AT, justBefore)).toBe(false);
    expect(isManualAssignmentExpired(PAID_AT, exact)).toBe(true);
  });

  it('should compute active deadlines for matching statuses and cap auto-search by 20m', () => {
    const modEnd = new Date(PAID_AT.getTime() + MODERATION_DEADLINE_MS);
    const autoEnd = new Date(CONFIRMED_AT.getTime() + AUTO_SEARCH_TIMEOUT_MS);
    const lateConfirmed = new Date(PAID_AT.getTime() + 15 * 60_000);
    const manualEnd = new Date(PAID_AT.getTime() + MANUAL_ASSIGNMENT_DEADLINE_MS);

    expect(activeModerationExpiresAt(ORDER_STATUS.AWAITING_CONFIRMATION, PAID_AT)).toEqual(modEnd);
    expect(activeModerationExpiresAt(ORDER_STATUS.CONFIRMED, PAID_AT)).toBeNull();
    expect(activeAutoSearchEndsAt(ORDER_STATUS.CONFIRMED, PAID_AT, CONFIRMED_AT)).toEqual(autoEnd);
    expect(activeAutoSearchEndsAt(ORDER_STATUS.CONFIRMED, PAID_AT, lateConfirmed)).toEqual(
      manualEnd,
    );
    expect(
      activeAutoSearchEndsAt(ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT, PAID_AT, CONFIRMED_AT),
    ).toBeNull();
    expect(activeAutoSearchEndsAt(ORDER_STATUS.CONFIRMED, null, null)).toBeNull();

    expect(activeAssignmentExpiresAt(ORDER_STATUS.CONFIRMED, PAID_AT)).toEqual(manualEnd);
    expect(activeAssignmentExpiresAt(ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT, PAID_AT)).toEqual(
      manualEnd,
    );
    expect(activeAssignmentExpiresAt(ORDER_STATUS.AWAITING_CONFIRMATION, PAID_AT)).toBeNull();
    expect(activeAssignmentExpiresAt(ORDER_STATUS.COURIER_ASSIGNED, PAID_AT)).toBeNull();
    expect(activeAssignmentExpiresAt(ORDER_STATUS.CANCELLED, PAID_AT)).toBeNull();
    expect(activeAssignmentExpiresAt(ORDER_STATUS.CONFIRMED, null)).toBeNull();
  });
});
