import { expect, test } from '@playwright/test';
import { NOTIFICATIONS_API_PATHS, type NotificationItem } from '@/shared/api';
import {
  NOTIFICATION_CATEGORY,
  NOTIFICATION_EVENT_TYPE,
  NOTIFICATION_READ_STATUS_FILTER,
} from '@/shared/config';
import { AUTH_STATUS, ROLE, useAuthStore } from '@/shared/session';
import { NOTIFICATION_LOAD_STATUS } from '../config/notification-config';
import { DEFAULT_NOTIFICATION_FILTERS } from '../lib/notification-filters';
import { resetNotificationStore, useNotificationStore } from './notification-store';

function setClientSession(userId: number, epoch = 1): void {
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

function makeItem(notificationId: number, isRead = false): NotificationItem {
  return {
    notificationId,
    category: NOTIFICATION_CATEGORY.ORDERS,
    eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
    title: `Уведомление ${notificationId}`,
    body: `Описание ${notificationId}`,
    payload: { orderId: notificationId },
    isRead,
    createdAt: new Date(`2026-12-03T10:0${notificationId}:00.000Z`),
    readAt: isRead ? new Date('2026-12-03T10:30:00.000Z') : null,
  };
}

function resolveFetchUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') {
    return input;
  }
  return input instanceof URL ? input.href : input.url;
}

test('should remove items read via REST or realtime when filtered to unread without double decrement', async () => {
  resetNotificationStore();
  setClientSession(5, 1);

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input) => {
    const url = resolveFetchUrl(input);
    if (url.includes(NOTIFICATIONS_API_PATHS.READ_SELECTED)) {
      return new Response(
        JSON.stringify({ updatedIds: [1, 2], updatedCount: 2, readAt: '2026-12-03T11:00:00.000Z' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response(JSON.stringify({ items: [], nextCursor: null, total: 0 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    useNotificationStore.setState({
      ownerUserId: 5,
      unreadCount: 3,
      total: 3,
      nextCursor: null,
      listStatus: NOTIFICATION_LOAD_STATUS.READY,
      filters: { ...DEFAULT_NOTIFICATION_FILTERS, status: NOTIFICATION_READ_STATUS_FILTER.UNREAD },
      items: [makeItem(1), makeItem(2), makeItem(3)],
      previewItems: [makeItem(1), makeItem(2), makeItem(3)],
    });

    const store = useNotificationStore.getState();
    store.toggleSelectionMode();
    store.toggleSelectNotification(1);
    store.toggleSelectNotification(2);
    expect(useNotificationStore.getState().selectedIds).toEqual([1, 2]);

    const res = await store.markSelectedRead();
    expect(res.ok).toBe(true);

    store.handleRealtimeReadBatch([1, 2], new Date('2026-12-03T11:00:00.000Z'));

    const next = useNotificationStore.getState();
    expect(next.unreadCount).toBe(1);
    expect(next.total).toBe(1);
    expect(next.items.map((item) => item.notificationId)).toEqual([3]);
    expect(next.isSelectionMode).toBe(false);
    expect(next.selectedIds).toEqual([]);

    store.handleRealtimeReadAll(new Date('2026-12-03T11:05:00.000Z'));
    expect(useNotificationStore.getState().unreadCount).toBe(0);
    expect(useNotificationStore.getState().items).toEqual([]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('should clear selection when filters or session owner change and resync concurrent unread count', async () => {
  resetNotificationStore();
  setClientSession(5, 1);

  const originalFetch = globalThis.fetch;
  let unreadCalls = 0;
  globalThis.fetch = (async (input) => {
    const url = resolveFetchUrl(input);
    if (url.includes(NOTIFICATIONS_API_PATHS.UNREAD_COUNT)) {
      unreadCalls += 1;
      if (unreadCalls === 1) {
        useNotificationStore.getState().handleRealtimeNew(makeItem(9));
        return new Response(JSON.stringify({ unreadCount: 0 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ unreadCount: 1 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ items: [], nextCursor: null, total: 0 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    useNotificationStore.setState({
      ownerUserId: 5,
      listStatus: NOTIFICATION_LOAD_STATUS.READY,
      items: [makeItem(1), makeItem(2)],
    });

    await useNotificationStore.getState().syncUnreadCount({ silent: true });
    expect(unreadCalls).toBe(2);
    expect(useNotificationStore.getState().unreadCount).toBe(1);

    const store = useNotificationStore.getState();
    store.toggleSelectionMode();
    store.selectAllDisplayed();
    expect(useNotificationStore.getState().selectedIds).toEqual([9, 2, 1]);

    await store.setFilters({ status: NOTIFICATION_READ_STATUS_FILTER.READ });
    expect(useNotificationStore.getState().isSelectionMode).toBe(false);
    expect(useNotificationStore.getState().selectedIds).toEqual([]);

    setClientSession(6, 2);
    useNotificationStore.getState().handleRealtimeNew(makeItem(10));
    expect(useNotificationStore.getState().ownerUserId).toBe(6);
    expect(useNotificationStore.getState().selectedIds).toEqual([]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
