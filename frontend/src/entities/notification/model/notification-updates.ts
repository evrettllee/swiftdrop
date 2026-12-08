import { LIST_COLLECTION, type ListPageSize } from '@/shared/config';
import { writePageSizePreference } from '@/shared/lib/list-params';
import { useAuthStore } from '@/shared/session';
import { NOTIFICATION_LOAD_STATUS } from '../config/notification-config';
import {
  type NotificationsQueryFilters,
  serializeNotificationFilters,
} from '../lib/notification-filters';
import { runListLoad } from './notification-loader';
import { abortListPaginationRequests } from './notification-session';
import type { NotificationStoreGetter, NotificationStoreSetter } from './notification-types';

export async function applyFilterUpdate(
  patch: Partial<NotificationsQueryFilters>,
  get: NotificationStoreGetter,
  set: NotificationStoreSetter,
): Promise<void> {
  const previous = get().filters;
  const nextFilters = { ...previous, ...patch };
  if (
    serializeNotificationFilters(previous) === serializeNotificationFilters(nextFilters) &&
    get().listStatus !== NOTIFICATION_LOAD_STATUS.ERROR
  ) {
    set(() => ({ filters: nextFilters, isSelectionMode: false, selectedIds: [] }));
    return;
  }
  abortListPaginationRequests();
  set((prev) => ({
    filters: nextFilters,
    nextCursor: null,
    listErrorMessage: null,
    loadMoreErrorMessage: null,
    isSelectionMode: false,
    selectedIds: [],
    listRequestId: prev.listRequestId + 1,
  }));
  await runListLoad(get, set);
}

export async function applyBatchSizeUpdate(
  batchSize: ListPageSize,
  get: NotificationStoreGetter,
  set: NotificationStoreSetter,
): Promise<void> {
  const userId = get().ownerUserId ?? useAuthStore.getState().user?.userId ?? null;
  writePageSizePreference(userId, LIST_COLLECTION.NOTIFICATIONS, batchSize);

  if (get().batchSize === batchSize && get().listStatus !== NOTIFICATION_LOAD_STATUS.ERROR) {
    return;
  }

  abortListPaginationRequests();
  set((prev) => ({
    batchSize,
    nextCursor: null,
    listErrorMessage: null,
    loadMoreErrorMessage: null,
    isSelectionMode: false,
    selectedIds: [],
    listRequestId: prev.listRequestId + 1,
  }));
  await runListLoad(get, set);
}
