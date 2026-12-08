import type { NotificationItem } from '@/shared/api';
import { NOTIFICATION_READ_STATUS_FILTER } from '@/shared/config';
import { NOTIFICATION_LOAD_STATUS } from '../config/notification-config';
import { markAllListRead, patchNotificationsBatchRead } from '../lib/notification-sort';
import type { NotificationStoreSnapshot } from './notification-types';

type ReconciledReadPatch = {
  items: NotificationItem[];
  previewItems: NotificationItem[];
  nextCursor?: string | null;
  total?: number | null;
  selectedIds?: number[];
  isSelectionMode?: boolean;
};

export function findNotificationItem(
  state: NotificationStoreSnapshot,
  notificationId: number,
): NotificationItem | undefined {
  return (
    state.items.find((item) => item.notificationId === notificationId) ??
    state.previewItems.find((item) => item.notificationId === notificationId)
  );
}

export function toggleSelectedNotificationId(
  selectedIds: readonly number[],
  notificationId: number,
): number[] {
  return selectedIds.includes(notificationId)
    ? selectedIds.filter((id) => id !== notificationId)
    : [...selectedIds, notificationId];
}

export function toggleSelectAllDisplayedIds(
  items: readonly NotificationItem[],
  selectedIds: readonly number[],
): number[] {
  const displayedIds = items.map((item) => item.notificationId);
  const selectedSet = new Set(selectedIds);
  const allSelected = displayedIds.length > 0 && displayedIds.every((id) => selectedSet.has(id));
  return allSelected ? [] : displayedIds;
}

function reconcileUnreadFilterRead(
  prev: NotificationStoreSnapshot,
  previewItems: NotificationItem[],
  readIds: ReadonlySet<number>,
  mode: 'ids' | 'all',
): { patch: ReconciledReadPatch; shouldReloadList: boolean } {
  if (mode === 'all') {
    return {
      patch: {
        items: [],
        previewItems,
        nextCursor: null,
        total: 0,
        selectedIds: [],
        isSelectionMode: false,
      },
      shouldReloadList: false,
    };
  }

  const items = prev.items.filter((item) => !readIds.has(item.notificationId));
  const removedCount = prev.items.length - items.length;
  const total = prev.total === null ? null : Math.max(0, prev.total - removedCount);

  return {
    patch: {
      items,
      previewItems,
      total,
      selectedIds: prev.selectedIds.filter((id) => !readIds.has(id)),
    },
    shouldReloadList: removedCount > 0 && prev.nextCursor !== null,
  };
}

export function reconcileReadNotifications(
  prev: NotificationStoreSnapshot,
  readIds: ReadonlySet<number>,
  readAt: Date,
  mode: 'ids' | 'all',
): { patch: ReconciledReadPatch; shouldReloadList: boolean } {
  const previewItems =
    mode === 'all'
      ? markAllListRead(prev.previewItems, readAt)
      : patchNotificationsBatchRead(prev.previewItems, readIds, readAt);

  if (prev.filters.status === NOTIFICATION_READ_STATUS_FILTER.UNREAD) {
    return reconcileUnreadFilterRead(prev, previewItems, readIds, mode);
  }

  const items =
    mode === 'all'
      ? markAllListRead(prev.items, readAt)
      : patchNotificationsBatchRead(prev.items, readIds, readAt);

  return {
    patch: {
      items,
      previewItems,
      ...(mode === 'all' ? { selectedIds: [], isSelectionMode: false } : {}),
    },
    shouldReloadList:
      prev.filters.status === NOTIFICATION_READ_STATUS_FILTER.READ &&
      prev.listStatus !== NOTIFICATION_LOAD_STATUS.IDLE,
  };
}
