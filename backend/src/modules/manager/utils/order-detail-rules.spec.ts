import {
  AUTO_SEARCH_TIMEOUT_MS,
  MANUAL_ASSIGNMENT_DEADLINE_MS,
  MODERATION_DEADLINE_MS,
} from '@/common/constants/orders.constants';
import { ORDER_STATUS_VALUES, type OrderStatus } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import type { SettledPaymentRow } from './manager-order-related-queries';
import { nextActionsChangeAt, toActions, toActor } from './order-detail-rules';
import { isConfirmPaymentBlocked } from './order-detail-payment';

const AT = new Date('2026-10-29T10:00:00.000Z');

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

  const LOCKED_ACTIONS = {
    canConfirm: false,
    canReject: false,
    canAssign: false,
    canReassign: false,
    canRestartAutoAssign: false,
    canCancel: false,
  };

  it('should disable moderation once the 5m window expires', () => {
    const paidAt = new Date('2026-10-29T10:00:00.000Z');
    const atDeadline = new Date(paidAt.getTime() + MODERATION_DEADLINE_MS);

    expect(toActions('awaiting_confirmation', paidAt, null, atDeadline)).toEqual(LOCKED_ACTIONS);
    expect(nextActionsChangeAt('awaiting_confirmation', paidAt, null, paidAt)).toEqual(atDeadline);
    expect(nextActionsChangeAt('awaiting_confirmation', paidAt, null, atDeadline)).toBeNull();
  });

  it('should disable restart once auto search expires and disable assign at the 20m deadline', () => {
    const paidAt = new Date('2026-10-29T10:00:00.000Z');
    const confirmedAt = new Date(paidAt.getTime() + 60_000);
    const afterAuto = new Date(confirmedAt.getTime() + AUTO_SEARCH_TIMEOUT_MS);
    const beforeDeadline = new Date(paidAt.getTime() + MANUAL_ASSIGNMENT_DEADLINE_MS - 1000);
    const atDeadline = new Date(paidAt.getTime() + MANUAL_ASSIGNMENT_DEADLINE_MS);

    expect(toActions('awaiting_manual_assignment', paidAt, confirmedAt, afterAuto)).toEqual({
      ...LOCKED_ACTIONS,
      canAssign: true,
      canCancel: true,
    });
    expect(toActions('awaiting_manual_assignment', paidAt, confirmedAt, beforeDeadline)).toEqual({
      ...LOCKED_ACTIONS,
      canAssign: true,
      canCancel: true,
    });
    expect(toActions('awaiting_manual_assignment', paidAt, confirmedAt, atDeadline)).toEqual({
      ...LOCKED_ACTIONS,
      canCancel: true,
    });
    expect(toActions('courier_assigned', paidAt, confirmedAt, atDeadline)).toEqual({
      ...LOCKED_ACTIONS,
      canReassign: true,
      canCancel: true,
    });
    expect(toActions('awaiting_confirmation', paidAt, null, paidAt, true)).toEqual({
      ...LOCKED_ACTIONS,
      canReject: true,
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

  it('should align confirm payment blocking across paid, review, refunded, ambiguous and pending refund states', () => {
    const paid: SettledPaymentRow = {
      paymentId: 1,
      status: PAYMENT_STATUS.PAID,
      paidAt: AT,
      refundedAt: null,
      refundStatus: null,
      refundInitiatedAt: null,
      refundRequiresReview: false,
      refundFailureCode: null,
    };

    expect(isConfirmPaymentBlocked([paid], 1, AT)).toBe(false);
    expect(isConfirmPaymentBlocked([{ ...paid, refundRequiresReview: true }], 1, AT)).toBe(true);
    expect(isConfirmPaymentBlocked([{ ...paid, refundStatus: 'pending' }], 1, AT)).toBe(true);
    expect(isConfirmPaymentBlocked([{ ...paid, refundInitiatedAt: AT }], 1, AT)).toBe(true);
    expect(isConfirmPaymentBlocked([{ ...paid, status: PAYMENT_STATUS.REFUNDED }], 1, AT)).toBe(
      true,
    );
    expect(
      isConfirmPaymentBlocked(
        [paid, { ...paid, paymentId: 2, status: PAYMENT_STATUS.REFUNDED }],
        null,
        AT,
      ),
    ).toBe(true);
  });
});
