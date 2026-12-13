import { expect, test } from '@playwright/test';
import type { NotificationItem } from '@/shared/api';
import {
  NOTIFICATION_CATEGORY,
  NOTIFICATION_EVENT_TYPE,
  NOTIFICATION_PERIOD_FILTER,
  NOTIFICATION_READ_STATUS_FILTER,
  NOTIFICATION_SORT_OPTION,
} from '@/shared/config';
import { ROLE } from '@/shared/session';
import {
  areNotificationFiltersDefault,
  compareNotifications,
  countActiveNotificationFilters,
  DEFAULT_NOTIFICATION_FILTERS,
  doesNotificationMatchFilters,
} from './notification-filters';

const NOW = new Date('2026-12-03T15:00:00.000Z');

function makeItem(overrides: Partial<NotificationItem> = {}): NotificationItem {
  return {
    notificationId: 10,
    category: NOTIFICATION_CATEGORY.ORDERS,
    eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
    title: 'Заказ оформлен',
    body: 'Ожидается назначение курьера',
    payload: { orderId: 48213 },
    isRead: false,
    createdAt: NOW,
    readAt: null,
    ...overrides,
  };
}

test('should evaluate status, category, period, search and role rules cleanly', () => {
  expect(areNotificationFiltersDefault(DEFAULT_NOTIFICATION_FILTERS)).toBe(true);
  expect(countActiveNotificationFilters(DEFAULT_NOTIFICATION_FILTERS)).toBe(0);

  const unreadTodayOrder = makeItem();
  expect(
    doesNotificationMatchFilters(
      unreadTodayOrder,
      {
        ...DEFAULT_NOTIFICATION_FILTERS,
        status: NOTIFICATION_READ_STATUS_FILTER.UNREAD,
        category: NOTIFICATION_CATEGORY.ORDERS,
        period: NOTIFICATION_PERIOD_FILTER.TODAY,
        search: '№48213',
      },
      ROLE.CLIENT,
      NOW,
    ),
  ).toBe(true);
  expect(
    doesNotificationMatchFilters(
      unreadTodayOrder,
      {
        ...DEFAULT_NOTIFICATION_FILTERS,
        search: '#48213',
      },
      ROLE.CLIENT,
      NOW,
    ),
  ).toBe(true);

  expect(
    doesNotificationMatchFilters(unreadTodayOrder, DEFAULT_NOTIFICATION_FILTERS, ROLE.ADMIN, NOW),
  ).toBe(false);

  const eightDaysAgo = makeItem({
    notificationId: 2,
    createdAt: new Date(NOW.getTime() - 8 * 24 * 60 * 60 * 1000),
    isRead: true,
    readAt: NOW,
  });
  expect(
    doesNotificationMatchFilters(
      eightDaysAgo,
      { ...DEFAULT_NOTIFICATION_FILTERS, period: NOTIFICATION_PERIOD_FILTER.DAYS_7 },
      ROLE.CLIENT,
      NOW,
    ),
  ).toBe(false);
  expect(
    doesNotificationMatchFilters(
      eightDaysAgo,
      { ...DEFAULT_NOTIFICATION_FILTERS, period: NOTIFICATION_PERIOD_FILTER.DAYS_30 },
      ROLE.CLIENT,
      NOW,
    ),
  ).toBe(true);
});

test('should sort newest and oldest with notificationId tie-breaker deterministically', () => {
  const older = makeItem({ notificationId: 1, createdAt: new Date('2026-12-03T10:00:00.000Z') });
  const sameTimeA = makeItem({
    notificationId: 2,
    createdAt: new Date('2026-12-03T12:00:00.000Z'),
  });
  const sameTimeB = makeItem({
    notificationId: 3,
    createdAt: new Date('2026-12-03T12:00:00.000Z'),
  });

  const desc = [older, sameTimeA, sameTimeB].sort((a, b) =>
    compareNotifications(a, b, NOTIFICATION_SORT_OPTION.NEWEST),
  );
  expect(desc.map((item) => item.notificationId)).toEqual([3, 2, 1]);

  const asc = [sameTimeB, older, sameTimeA].sort((a, b) =>
    compareNotifications(a, b, NOTIFICATION_SORT_OPTION.OLDEST),
  );
  expect(asc.map((item) => item.notificationId)).toEqual([1, 2, 3]);
});

test('should evaluate Today and 7-day boundaries using Europe/Minsk calendar midnight', () => {
  const minskLateNight = new Date('2026-12-03T20:30:00.000Z');
  const beforeMinskMidnight = new Date('2026-12-02T20:59:59.000Z');
  const justAfterMinskMidnight = new Date('2026-12-02T21:00:00.000Z');

  expect(
    doesNotificationMatchFilters(
      makeItem({ notificationId: 11, createdAt: beforeMinskMidnight }),
      { ...DEFAULT_NOTIFICATION_FILTERS, period: NOTIFICATION_PERIOD_FILTER.TODAY },
      ROLE.CLIENT,
      minskLateNight,
    ),
  ).toBe(false);
  expect(
    doesNotificationMatchFilters(
      makeItem({ notificationId: 12, createdAt: justAfterMinskMidnight }),
      { ...DEFAULT_NOTIFICATION_FILTERS, period: NOTIFICATION_PERIOD_FILTER.TODAY },
      ROLE.CLIENT,
      minskLateNight,
    ),
  ).toBe(true);
});
