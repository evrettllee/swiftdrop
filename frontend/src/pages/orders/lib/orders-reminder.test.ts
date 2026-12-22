import { expect, test } from '@playwright/test';
import { ORDER_STATUS, type OrderListItem } from '@/shared/api';
import { findStaleReviewedPromptOrderId, resolveOrdersReminder } from './orders-reminder';

function makeOrder(orderId: number, hasReview = false): OrderListItem {
  return {
    orderId,
    status: ORDER_STATUS.DELIVERED,
    price: 15,
    currency: 'BYN',
    createdAt: new Date('2026-10-20T10:00:00.000Z'),
    estimatedDeliveryAt: null,
    pickup: { city: 'Минск', street: 'Свердлова', house: '13а', apartment: null },
    delivery: { city: 'Минск', street: 'Притыцкого', house: '83', apartment: null },
    courier: { name: 'Дмитрий Соколов' },
    hasReview,
  };
}

test('should show single-order reminder only when one unrated order has a reliable undismissed id', () => {
  expect(
    resolveOrdersReminder({
      unratedCount: 1,
      isUnratedFilterActive: false,
      userId: 7,
      promptUserId: 7,
      promptOrderId: 48201,
      latestOrderId: 48201,
      isOrderDismissed: () => false,
      isAggregateDismissed: false,
      visibleItems: [makeOrder(48201, false)],
    }),
  ).toEqual({ kind: 'single', orderId: 48201 });
});

test('should fall back to aggregate reminder when single order id is missing or stale and never guess', () => {
  expect(
    resolveOrdersReminder({
      unratedCount: 1,
      isUnratedFilterActive: false,
      userId: 7,
      promptUserId: null,
      promptOrderId: null,
      latestOrderId: null,
      isOrderDismissed: () => false,
      isAggregateDismissed: false,
      visibleItems: [makeOrder(99999, false)],
    }),
  ).toEqual({ kind: 'aggregate', count: 1 });

  expect(
    resolveOrdersReminder({
      unratedCount: 1,
      isUnratedFilterActive: false,
      userId: 7,
      promptUserId: 7,
      promptOrderId: 48201,
      latestOrderId: 48201,
      isOrderDismissed: () => false,
      isAggregateDismissed: false,
      visibleItems: [makeOrder(48201, true)],
    }),
  ).toEqual({ kind: 'aggregate', count: 1 });
});

test('should keep dismissed single order hidden and isolate reminders between users', () => {
  expect(
    resolveOrdersReminder({
      unratedCount: 1,
      isUnratedFilterActive: false,
      userId: 7,
      promptUserId: 7,
      promptOrderId: null,
      latestOrderId: 48201,
      isOrderDismissed: (uid, oid) => uid === 7 && oid === 48201,
      isAggregateDismissed: false,
      visibleItems: [makeOrder(48201, false)],
    }),
  ).toEqual({ kind: 'none' });

  expect(
    resolveOrdersReminder({
      unratedCount: 1,
      isUnratedFilterActive: false,
      userId: 8,
      promptUserId: 7,
      promptOrderId: 48201,
      latestOrderId: 48201,
      isOrderDismissed: (uid, oid) => uid === 7 && oid === 48201,
      isAggregateDismissed: false,
      visibleItems: [],
    }),
  ).toEqual({ kind: 'aggregate', count: 1 });
});

test('should handle multiple unrated orders, zero unrated, active filter, and stale reviewed ids', () => {
  expect(
    resolveOrdersReminder({
      unratedCount: 3,
      isUnratedFilterActive: false,
      userId: 7,
      promptUserId: 7,
      promptOrderId: 48201,
      latestOrderId: 48201,
      isOrderDismissed: () => false,
      isAggregateDismissed: false,
      visibleItems: [],
    }),
  ).toEqual({ kind: 'aggregate', count: 3 });

  expect(
    resolveOrdersReminder({
      unratedCount: 3,
      isUnratedFilterActive: true,
      userId: 7,
      promptUserId: 7,
      promptOrderId: 48201,
      latestOrderId: 48201,
      isOrderDismissed: () => false,
      isAggregateDismissed: false,
      visibleItems: [],
    }),
  ).toEqual({ kind: 'none' });

  expect(
    resolveOrdersReminder({
      unratedCount: 0,
      isUnratedFilterActive: false,
      userId: 7,
      promptUserId: 7,
      promptOrderId: 48201,
      latestOrderId: 48201,
      isOrderDismissed: () => false,
      isAggregateDismissed: false,
      visibleItems: [],
    }),
  ).toEqual({ kind: 'none' });

  expect(findStaleReviewedPromptOrderId(7, 7, 48201, [makeOrder(48201, true)])).toBe(48201);
  expect(findStaleReviewedPromptOrderId(7, 8, 48201, [makeOrder(48201, true)])).toBeNull();
});
