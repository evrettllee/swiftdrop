import type { NotificationItem } from '@/shared/api';
import { NOTIFICATION_SORT_OPTION, type NotificationSortOption } from '@/shared/config';
import { compareNotifications } from './notification-filters';

export function mergeNotificationsUnique(
  existing: readonly NotificationItem[],
  incoming: readonly NotificationItem[],
  sort: NotificationSortOption = NOTIFICATION_SORT_OPTION.NEWEST,
): NotificationItem[] {
  const byId = new Map<number, NotificationItem>();
  for (const item of existing) {
    byId.set(item.notificationId, item);
  }
  for (const item of incoming) {
    byId.set(item.notificationId, item);
  }
  return [...byId.values()].sort((left, right) => compareNotifications(left, right, sort));
}

export function upsertNotificationLimited(
  existing: readonly NotificationItem[],
  incoming: NotificationItem,
  limit: number,
): NotificationItem[] {
  return mergeNotificationsUnique(existing, [incoming], NOTIFICATION_SORT_OPTION.NEWEST).slice(
    0,
    limit,
  );
}

export function patchNotificationsBatchRead(
  list: readonly NotificationItem[],
  notificationIds: ReadonlySet<number>,
  readAt: Date,
): NotificationItem[] {
  let changed = false;
  const next = list.map((item) => {
    if (!notificationIds.has(item.notificationId) || item.isRead) {
      return item;
    }
    changed = true;
    return {
      ...item,
      isRead: true,
      readAt: item.readAt ?? readAt,
    };
  });
  return changed ? next : [...list];
}

export function patchNotificationRead(
  list: readonly NotificationItem[],
  notificationId: number,
  readAt: Date,
): NotificationItem[] {
  return patchNotificationsBatchRead(list, new Set([notificationId]), readAt);
}

export function markAllListRead(
  list: readonly NotificationItem[],
  readAt: Date,
): NotificationItem[] {
  let changed = false;
  const next = list.map((item) => {
    if (item.isRead) {
      return item;
    }
    changed = true;
    return {
      ...item,
      isRead: true,
      readAt: item.readAt ?? readAt,
    };
  });
  return changed ? next : [...list];
}
