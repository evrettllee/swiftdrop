import type { NotificationItem } from '@/shared/api';
import { NOTIFICATION_SORT_OPTION } from '@/shared/config';
import { useAuthStore } from '@/shared/session';
import { NOTIFICATION_PREVIEW_LIMIT } from '../config/notification-config';
import { doesNotificationMatchFilters } from '../lib/notification-filters';
import { mergeNotificationsUnique, upsertNotificationLimited } from '../lib/notification-sort';
import { runListLoad } from './notification-loader';
import { findNotificationItem, reconcileReadNotifications } from './notification-reconcile';
import {
  bumpUnreadMutationSeq,
  claimUnreadReadIds,
  resolveSessionContext,
} from './notification-session';
import type { NotificationStoreGetter, NotificationStoreSetter } from './notification-types';

export function applyRealtimeNewNotification(
  notification: NotificationItem,
  get: NotificationStoreGetter,
  set: NotificationStoreSetter,
): boolean {
  const context = resolveSessionContext(get, set);
  const role = useAuthStore.getState().user?.role ?? null;
  if (context === null || role === null) {
    return false;
  }
  const existing = findNotificationItem(get(), notification.notificationId);
  const isNewUnread = existing === undefined && !notification.isRead;
  if (isNewUnread) {
    bumpUnreadMutationSeq();
  }
  set((prev) => {
    const matchesList = doesNotificationMatchFilters(notification, prev.filters, role);
    const canInsertIntoList =
      matchesList &&
      (prev.items.length > 0 || prev.listStatus !== 'idle') &&
      (prev.filters.sort === NOTIFICATION_SORT_OPTION.NEWEST || prev.nextCursor === null);

    return {
      previewItems: upsertNotificationLimited(
        prev.previewItems,
        notification,
        NOTIFICATION_PREVIEW_LIMIT,
      ),
      items: canInsertIntoList
        ? mergeNotificationsUnique(prev.items, [notification], prev.filters.sort)
        : prev.items,
      unreadCount: isNewUnread ? (prev.unreadCount ?? 0) + 1 : prev.unreadCount,
      total:
        existing === undefined && matchesList && prev.total !== null ? prev.total + 1 : prev.total,
    };
  });
  return isNewUnread;
}

export function applyRealtimeNotificationRead(
  notificationId: number,
  readAt: Date,
  get: NotificationStoreGetter,
  set: NotificationStoreSetter,
): void {
  applyRealtimeNotificationsReadBatch([notificationId], readAt, get, set);
}

export function applyRealtimeNotificationsReadBatch(
  notificationIds: readonly number[],
  readAt: Date,
  get: NotificationStoreGetter,
  set: NotificationStoreSetter,
): void {
  const context = resolveSessionContext(get, set);
  if (context === null || notificationIds.length === 0) {
    return;
  }
  const claimedCount = claimUnreadReadIds(notificationIds).length;
  bumpUnreadMutationSeq();
  const idSet = new Set(notificationIds);
  let shouldReload = false;

  set((prev) => {
    let unreadMatchCount = 0;
    if (claimedCount > 0) {
      for (const id of notificationIds) {
        const item = findNotificationItem(prev, id);
        if (item === undefined || !item.isRead) {
          unreadMatchCount += 1;
        }
      }
    }
    const decrement = Math.min(claimedCount, unreadMatchCount);
    const reconciled = reconcileReadNotifications(prev, idSet, readAt, 'ids');
    shouldReload = reconciled.shouldReloadList;
    return {
      ...reconciled.patch,
      unreadCount: prev.unreadCount === null ? null : Math.max(0, prev.unreadCount - decrement),
    };
  });

  if (shouldReload) {
    void runListLoad(get, set);
  }
}

export function applyRealtimeNotificationsReadAll(
  readAt: Date,
  get: NotificationStoreGetter,
  set: NotificationStoreSetter,
): void {
  const context = resolveSessionContext(get, set);
  if (context === null) {
    return;
  }
  bumpUnreadMutationSeq();
  let shouldReload = false;

  set((prev) => {
    const reconciled = reconcileReadNotifications(prev, new Set(), readAt, 'all');
    shouldReload = reconciled.shouldReloadList;
    return {
      ...reconciled.patch,
      unreadCount: 0,
    };
  });

  if (shouldReload) {
    void runListLoad(get, set);
  }
}
