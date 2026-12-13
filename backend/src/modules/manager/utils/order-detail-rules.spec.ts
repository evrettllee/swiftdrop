import {
  AUTO_SEARCH_TIMEOUT_MS,
  MANUAL_ASSIGNMENT_DEADLINE_MS,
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
  it('should be unpaid without a paid or a refunded attempt', () => {
    expect(toPayment([])).toEqual({
      state: 'unpaid',
      paidAt: null,
      refundedAt: null,
      ...BASE_PAYMENT,
    });
  });

  it('should be paid with the time of the payment', () => {
    expect(toPayment([{ status: 'paid', paidAt: AT, refundedAt: null, ...BASE_PAYMENT }])).toEqual({
      state: 'paid',
      paidAt: AT,
      refundedAt: null,
      ...BASE_PAYMENT,
    });
  });

  it('should be refunded with both times when nothing stays paid', () => {
    expect(
      toPayment([{ status: 'refunded', paidAt: AT, refundedAt: LATER, ...BASE_PAYMENT }]),
    ).toEqual({
      state: 'refunded',
      paidAt: AT,
      refundedAt: LATER,
      ...BASE_PAYMENT,
    });
  });

  it('should stay paid when a second payment was refunded', () => {
    const rows = [
      { status: 'paid', paidAt: AT, refundedAt: null, ...BASE_PAYMENT },
      { status: 'refunded', paidAt: LATER, refundedAt: LATER, ...BASE_PAYMENT },
    ] as const;

    expect(toPayment(rows)).toEqual({
      state: 'paid',
      paidAt: AT,
      refundedAt: null,
      ...BASE_PAYMENT,
    });
  });
});

describe('toActions', () => {
  const EXPECTED: Record<OrderStatus, [boolean, boolean, boolean, boolean]> = {
    pending: [false, false, false, true],
    confirmed: [true, false, false, true],
    awaiting_manual_assignment: [true, false, true, true],
    courier_assigned: [false, true, true, true],
    picked_up: [false, false, false, false],
    in_transit: [false, false, false, false],
    delivered: [false, false, false, false],
    cancelled: [false, false, false, false],
    rejected: [false, false, false, false],
  };

  it.each(ORDER_STATUS_VALUES)('should allow the actions of the status %s', (status) => {
    const [canAssign, canReassign, canRestartAutoAssign, canCancel] = EXPECTED[status];

    expect(toActions(status)).toEqual({
      canAssign,
      canReassign,
      canRestartAutoAssign,
      canCancel,
    });
  });

  it('should disable restart once auto search expires and disable assign at the 20m deadline', () => {
    const paidAt = new Date('2026-10-29T10:00:00.000Z');
    const afterAuto = new Date(paidAt.getTime() + AUTO_SEARCH_TIMEOUT_MS);
    const beforeDeadline = new Date(paidAt.getTime() + MANUAL_ASSIGNMENT_DEADLINE_MS - 1000);
    const atDeadline = new Date(paidAt.getTime() + MANUAL_ASSIGNMENT_DEADLINE_MS);

    expect(toActions('awaiting_manual_assignment', paidAt, afterAuto)).toMatchObject({
      canAssign: true,
      canRestartAutoAssign: false,
      canCancel: true,
    });
    expect(toActions('awaiting_manual_assignment', paidAt, beforeDeadline)).toMatchObject({
      canAssign: true,
      canRestartAutoAssign: false,
      canCancel: true,
    });
    expect(toActions('awaiting_manual_assignment', paidAt, atDeadline)).toMatchObject({
      canAssign: false,
      canRestartAutoAssign: false,
      canCancel: true,
    });
    expect(toActions('courier_assigned', paidAt, atDeadline)).toEqual({
      canAssign: false,
      canReassign: true,
      canRestartAutoAssign: false,
      canCancel: true,
    });
  });

  it('should compute nextActionsChangeAt cleanly across 10m and 20m boundaries', () => {
    const paidAt = new Date('2026-10-29T10:00:00.000Z');
    const beforeAuto = new Date(paidAt.getTime() + 4 * 60_000);
    const between = new Date(paidAt.getTime() + 12 * 60_000);
    const atDeadline = new Date(paidAt.getTime() + MANUAL_ASSIGNMENT_DEADLINE_MS);

    expect(nextActionsChangeAt('awaiting_manual_assignment', paidAt, beforeAuto)).toEqual(
      new Date(paidAt.getTime() + AUTO_SEARCH_TIMEOUT_MS),
    );
    expect(nextActionsChangeAt('awaiting_manual_assignment', paidAt, between)).toEqual(atDeadline);
    expect(nextActionsChangeAt('awaiting_manual_assignment', paidAt, atDeadline)).toBeNull();
    expect(nextActionsChangeAt('awaiting_manual_assignment', null, beforeAuto)).toBeNull();
  });
});
