import { expect, test } from '@playwright/test';
import type { NotificationItem } from '@/shared/api';
import { NOTIFICATION_CATEGORY, NOTIFICATION_EVENT_TYPE } from '@/shared/config';
import { groupNotificationsByDate } from './notification-groups';

const NOW = new Date('2026-12-03T15:00:00.000Z');

function makeDatedItem(notificationId: number, iso: string): NotificationItem {
  return {
    notificationId,
    category: NOTIFICATION_CATEGORY.ORDERS,
    eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
    title: `Событие ${notificationId}`,
    body: 'Текст',
    payload: { orderId: notificationId },
    isRead: false,
    createdAt: new Date(iso),
    readAt: null,
  };
}

test('should group notifications into Сегодня, Вчера, and formatted dates preserving sort order', () => {
  const todayItem = makeDatedItem(3, '2026-12-03T11:00:00.000Z');
  const yesterdayItem = makeDatedItem(2, '2026-12-02T14:00:00.000Z');
  const olderItem = makeDatedItem(1, '2026-11-28T09:00:00.000Z');

  const descGroups = groupNotificationsByDate([todayItem, yesterdayItem, olderItem], NOW);
  expect(descGroups.map((group) => group.label)).toEqual(['Сегодня', 'Вчера', '28 ноября']);

  const ascGroups = groupNotificationsByDate([olderItem, yesterdayItem, todayItem], NOW);
  expect(ascGroups.map((group) => group.label)).toEqual(['28 ноября', 'Вчера', 'Сегодня']);
});

test('should resolve Сегодня and Вчера across UTC midnight using Europe/Minsk timezone', () => {
  const minskAfterMidnight = new Date('2026-12-03T21:15:00.000Z');
  const sameMinskDay = makeDatedItem(10, '2026-12-03T21:05:00.000Z');
  const prevMinskDay = makeDatedItem(11, '2026-12-03T20:55:00.000Z');

  const groups = groupNotificationsByDate([sameMinskDay, prevMinskDay], minskAfterMidnight);
  expect(groups.map((group) => group.label)).toEqual(['Сегодня', 'Вчера']);
});
