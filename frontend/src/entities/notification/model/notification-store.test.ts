import { expect, test } from '@playwright/test';
import type { NotificationItem } from '@/shared/api';
import {
  NOTIFICATION_CATEGORY,
  NOTIFICATION_EVENT_TYPE,
  NOTIFICATION_READ_STATUS_FILTER,
  NOTIFICATION_SORT_OPTION,
} from '@/shared/config';
import { AUTH_STATUS, ROLE, useAuthStore } from '@/shared/session';
import {
  DEFAULT_NOTIFICATION_FILTERS,
  NOTIFICATION_CATEGORY_ALL,
} from '../lib/notification-filters';
import { NOTIFICATION_LOAD_STATUS } from '../config/notification-config';
import { resetNotificationStore, useNotificationStore } from './notification-store';

function setSignedInUser(userId: number, epoch = 1): void {
  useAuthStore.setState({
    status: AUTH_STATUS.AUTHENTICATED,
    sessionEpoch: epoch,
    user: {
      userId,
      firstName: 'Тест',
      lastName: 'Юзер',
      email: `user${userId}@example.com`,
      phone: null,
      role: ROLE.CLIENT,
      emailVerified: true,
      avatarUrl: null,
    },
  });
}

function makeItem(notificationId: number, createdIso: string, isRead = false): NotificationItem {
  return {
    notificationId,
    category: NOTIFICATION_CATEGORY.ORDERS,
    eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
    title: `Уведомление ${notificationId}`,
    body: `Описание ${notificationId}`,
    payload: { orderId: notificationId },
    isRead,
    createdAt: new Date(createdIso),
    readAt: isRead ? new Date(createdIso) : null,
  };
}

test('should dedupe realtime notifications, cap preview to five items and keep unread count accurate', () => {
  resetNotificationStore();
  setSignedInUser(10, 1);

  const store = useNotificationStore.getState();
  for (let index = 1; index <= 6; index += 1) {
    store.handleRealtimeNew(makeItem(index, `2026-12-03T10:0${index}:00.000Z`, false));
  }
  store.handleRealtimeNew(makeItem(6, '2026-12-03T10:06:00.000Z', false));

  const after = useNotificationStore.getState();
  expect(after.unreadCount).toBe(6);
  expect(after.previewItems).toHaveLength(5);
  expect(after.previewItems.map((item) => item.notificationId)).toEqual([6, 5, 4, 3, 2]);
});

test('should decrement unread count cleanly without double-decrement on realtime read', () => {
  resetNotificationStore();
  setSignedInUser(10, 1);

  useNotificationStore.setState({
    ownerUserId: 10,
    unreadCount: 2,
    items: [
      makeItem(2, '2026-12-03T10:02:00.000Z', false),
      makeItem(1, '2026-12-03T10:01:00.000Z', false),
    ],
    previewItems: [
      makeItem(2, '2026-12-03T10:02:00.000Z', false),
      makeItem(1, '2026-12-03T10:01:00.000Z', false),
    ],
  });

  const store = useNotificationStore.getState();
  const readAt = new Date('2026-12-03T10:05:00.000Z');
  store.handleRealtimeRead(2, readAt);
  store.handleRealtimeRead(2, readAt);

  expect(useNotificationStore.getState().unreadCount).toBe(1);
  expect(useNotificationStore.getState().items[0].isRead).toBe(true);

  store.handleRealtimeReadAll(readAt);
  expect(useNotificationStore.getState().unreadCount).toBe(0);
  expect(useNotificationStore.getState().items.every((item) => item.isRead)).toBe(true);
});

test('should isolate store when authenticated owner changes or resets', () => {
  resetNotificationStore();
  setSignedInUser(10, 1);
  useNotificationStore.getState().handleRealtimeNew(makeItem(1, '2026-12-03T10:01:00.000Z'));

  setSignedInUser(20, 2);
  useNotificationStore.getState().handleRealtimeNew(makeItem(99, '2026-12-03T11:00:00.000Z'));

  const state = useNotificationStore.getState();
  expect(state.ownerUserId).toBe(20);
  expect(state.unreadCount).toBe(1);
  expect(state.previewItems.map((item) => item.notificationId)).toEqual([99]);

  resetNotificationStore();
  expect(useNotificationStore.getState().ownerUserId).toBeNull();
  expect(useNotificationStore.getState().unreadCount).toBeNull();
  expect(useNotificationStore.getState().previewItems).toHaveLength(0);
});

test('should respect active filters and sorting on realtime arrival while preserving global unread count', () => {
  resetNotificationStore();
  setSignedInUser(10, 1);

  useNotificationStore.setState({
    ownerUserId: 10,
    unreadCount: 1,
    total: 1,
    nextCursor: null,
    listStatus: NOTIFICATION_LOAD_STATUS.READY,
    filters: {
      ...DEFAULT_NOTIFICATION_FILTERS,
      status: NOTIFICATION_READ_STATUS_FILTER.UNREAD,
      category: NOTIFICATION_CATEGORY.SUPPORT,
      sort: NOTIFICATION_SORT_OPTION.OLDEST,
    },
    items: [
      {
        ...makeItem(1, '2026-12-03T09:00:00.000Z', false),
        category: NOTIFICATION_CATEGORY.SUPPORT,
      },
    ],
    previewItems: [
      {
        ...makeItem(1, '2026-12-03T09:00:00.000Z', false),
        category: NOTIFICATION_CATEGORY.SUPPORT,
      },
    ],
  });

  const nonMatchingOrder = makeItem(2, '2026-12-03T10:00:00.000Z', false);
  useNotificationStore.getState().handleRealtimeNew(nonMatchingOrder);
  expect(useNotificationStore.getState().unreadCount).toBe(2);
  expect(useNotificationStore.getState().items.map((item) => item.notificationId)).toEqual([1]);
  expect(useNotificationStore.getState().previewItems[0].notificationId).toBe(2);

  const matchingSupport = {
    ...makeItem(3, '2026-12-03T11:00:00.000Z', false),
    category: NOTIFICATION_CATEGORY.SUPPORT,
  };
  useNotificationStore.getState().handleRealtimeNew(matchingSupport);
  expect(useNotificationStore.getState().unreadCount).toBe(3);
  expect(useNotificationStore.getState().items.map((item) => item.notificationId)).toEqual([1, 3]);
  expect(DEFAULT_NOTIFICATION_FILTERS.category).toBe(NOTIFICATION_CATEGORY_ALL);
});
