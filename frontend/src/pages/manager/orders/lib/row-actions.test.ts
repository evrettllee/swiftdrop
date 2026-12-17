import { expect, test } from '@playwright/test';
import { ORDER_STATUS } from '@/shared/api';
import type { ManagerOrderListItem } from '@/shared/staff-api';
import { ORDERS_TAB } from '../config/list';
import { isInTab } from '../model/orders-view';
import { canAssignRow, canCancelRow, canConfirmRow, canRejectRow } from './row-actions';

function listItem(patch: Partial<ManagerOrderListItem> = {}): ManagerOrderListItem {
  return {
    id: 1,
    createdAt: new Date('2026-10-26T12:00:00Z'),
    status: ORDER_STATUS.AWAITING_CONFIRMATION,
    statusChangedAt: new Date('2026-10-26T12:01:00Z'),
    price: 12.5,
    client: { name: 'Анна', phone: null },
    route: {
      from: { street: 'Кирова', house: '1' },
      to: { street: 'Ленина', house: '2' },
    },
    courier: null,
    fragile: false,
    paymentState: 'paid',
    actions: {
      canConfirm: true,
      canReject: true,
      canAssign: false,
      canReassign: false,
      canRestartAutoAssign: false,
      canCancel: false,
    },
    actionsExpireAt: null,
    ...patch,
  };
}

test('should include awaiting_confirmation in attention tab and rejected in cancelled tab', () => {
  expect(isInTab(ORDERS_TAB.ATTENTION, ORDER_STATUS.AWAITING_CONFIRMATION)).toBe(true);
  expect(isInTab(ORDERS_TAB.ATTENTION, ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT)).toBe(true);
  expect(isInTab(ORDERS_TAB.ACTIVE, ORDER_STATUS.AWAITING_CONFIRMATION)).toBe(false);
  expect(isInTab(ORDERS_TAB.CANCELLED, ORDER_STATUS.REJECTED)).toBe(true);
});

test('should expose row action permissions strictly from backend actions flags', () => {
  const moderating = listItem();
  expect([
    canConfirmRow(moderating),
    canRejectRow(moderating),
    canAssignRow(moderating),
    canCancelRow(moderating),
  ]).toEqual([true, true, false, false]);
});
