import {
  AUTO_SEARCH_TIMEOUT_MS,
  MANUAL_ASSIGNMENT_DEADLINE_MS,
  MODERATION_DEADLINE_MS,
} from '@/common/constants/orders.constants';
import { ORDER_STATUS_VALUES, type OrderStatus } from '@/common/enums/order-status.enum';
import { nextActionsChangeAt, toActions, toActor, toPayment } from './order-detail-rules';

const AT = new Date('2026-10-29T10:00:00.000Z');
const LATER = new Date('2026-10-29T11:00:00.000Z');

describe('toActor', () => {
  it.each([
    [7, 'client', 'client'],
    [9, 'courier', 'courier'],
    [2, 'manager', 'staff'],
    [1, 'admin', 'staff'],
    [null, null, 'system'],
  ] as const)('should read the user %s with the role %s as %s', (changedBy, role, actor) => {
    expect(toActor(changedBy, role)).toBe(actor);
  });
});

const BASE_PAYMENT = {
  refundStatus: null,
  refundRequiresReview: false,
  refundFailureCode: null,
} as const;

describe('toPayment', () => {
  it.each([
    ['unpaid', [], { state: 'unpaid', paidAt: null, refundedAt: null }],
    [
      'paid',
      [{ status: 'paid', paidAt: AT, refundedAt: null, ...BASE_PAYMENT }],
      { state: 'paid', paidAt: AT, refundedAt: null },
    ],
    [
      'refunded',
      [{ status: 'refunded', paidAt: AT, refundedAt: LATER, ...BASE_PAYMENT }],
      { state: 'refunded', paidAt: AT, refundedAt: LATER },
    ],
    [
      'still paid after second refund',
      [
        { status: 'paid', paidAt: AT, refundedAt: null, ...BASE_PAYMENT },
        { status: 'refunded', paidAt: LATER, refundedAt: LATER, ...BASE_PAYMENT },
      ],
      { state: 'paid', paidAt: AT, refundedAt: null },
    ],
  ] as const)('should resolve payment state as %s', (_, rows, expected) => {
    expect(toPayment(rows)).toEqual({ ...expected, ...BASE_PAYMENT });
  });
});

describe('toActions', () => {
  const EXPECTED: Record<OrderStatus, [boolean, boolean, boolean, boolean, boolean, boolean]> = {
    pending: [false, false, false, false, false, true],
    awaiting_confirmation: [true, true, false, false, false, false],
    confirmed: [false, false, true, false, false, true],
    awaiting_manual_assignment: [false, false, true, false, true, true],
    courier_assigned: [false, false, false, true, true, true],
    picked_up: [false, false, false, false, false, false],
    in_transit: [false, false, false, false, false, false],
    delivered: [false, false, false, false, false, false],
    cancelled: [false, false, false, false, false, false],
    rejected: [false, false, false, false, false, false],
  };

  it.each(ORDER_STATUS_VALUES)('should allow the actions of the status %s', (status) => {
    const [canConfirm, canReject, canAssign, canReassign, canRestartAutoAssign, canCancel] =
      EXPECTED[status];

    expect(toActions(status, AT, AT, AT)).toEqual({
      canConfirm,
      canReject,
      canAssign,
      canReassign,
      canRestartAutoAssign,
      canCancel,
    });
  });

  it('should disable moderation once the 5m window expires', () => {
    const paidAt = new Date('2026-10-29T10:00:00.000Z');
    const atDeadline = new Date(paidAt.getTime() + MODERATION_DEADLINE_MS);

    expect(toActions('awaiting_confirmation', paidAt, null, atDeadline)).toEqual({
      canConfirm: false,
      canReject: false,
      canAssign: false,
      canReassign: false,
      canRestartAutoAssign: false,
      canCancel: false,
    });
    expect(nextActionsChangeAt('awaiting_confirmation', paidAt, null, paidAt)).toEqual(atDeadline);
    expect(nextActionsChangeAt('awaiting_confirmation', paidAt, null, atDeadline)).toBeNull();
  });

  it('should disable restart once auto search expires and disable assign at the 20m deadline', () => {
    const paidAt = new Date('2026-10-29T10:00:00.000Z');
    const confirmedAt = new Date(paidAt.getTime() + 60_000);
    const afterAuto = new Date(confirmedAt.getTime() + AUTO_SEARCH_TIMEOUT_MS);
    const beforeDeadline = new Date(paidAt.getTime() + MANUAL_ASSIGNMENT_DEADLINE_MS - 1000);
    const atDeadline = new Date(paidAt.getTime() + MANUAL_ASSIGNMENT_DEADLINE_MS);

    expect(toActions('awaiting_manual_assignment', paidAt, confirmedAt, afterAuto)).toMatchObject({
      canConfirm: false,
      canReject: false,
      canAssign: true,
      canRestartAutoAssign: false,
      canCancel: true,
    });
    expect(
      toActions('awaiting_manual_assignment', paidAt, confirmedAt, beforeDeadline),
    ).toMatchObject({
      canAssign: true,
      canRestartAutoAssign: false,
      canCancel: true,
    });
    expect(toActions('awaiting_manual_assignment', paidAt, confirmedAt, atDeadline)).toMatchObject({
      canAssign: false,
      canRestartAutoAssign: false,
      canCancel: true,
    });
    expect(toActions('courier_assigned', paidAt, confirmedAt, atDeadline)).toEqual({
      canConfirm: false,
      canReject: false,
      canAssign: false,
      canReassign: true,
      canRestartAutoAssign: false,
      canCancel: true,
    });
  });

  it('should compute nextActionsChangeAt cleanly across moderation, auto search and 20m boundaries', () => {
    const paidAt = new Date('2026-10-29T10:00:00.000Z');
    const confirmedAt = new Date(paidAt.getTime() + 2 * 60_000);
    const beforeAuto = new Date(confirmedAt.getTime() + 4 * 60_000);
    const between = new Date(confirmedAt.getTime() + 12 * 60_000);
    const atDeadline = new Date(paidAt.getTime() + MANUAL_ASSIGNMENT_DEADLINE_MS);
    const autoEnd = new Date(confirmedAt.getTime() + AUTO_SEARCH_TIMEOUT_MS);

    expect(
      nextActionsChangeAt('awaiting_manual_assignment', paidAt, confirmedAt, beforeAuto),
    ).toEqual(autoEnd);
    expect(nextActionsChangeAt('awaiting_manual_assignment', paidAt, confirmedAt, between)).toEqual(
      atDeadline,
    );
    expect(
      nextActionsChangeAt('awaiting_manual_assignment', paidAt, confirmedAt, atDeadline),
    ).toBeNull();
    expect(
      nextActionsChangeAt('awaiting_manual_assignment', null, confirmedAt, beforeAuto),
    ).toBeNull();
  });
});
