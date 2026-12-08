import { API_ERROR_MESSAGES, getApiErrorMessage } from '@/shared/api';
import { LIST_COLLECTION } from '@/shared/config';
import { readPageSizePreference } from '@/shared/lib/list-params';
import { listNotifications } from '../api/notification-api';
import {
  NOTIFICATION_LOAD_STATUS,
  NOTIFICATION_PREVIEW_LIMIT,
} from '../config/notification-config';
import {
  areNotificationFiltersDefault,
  type NotificationsQueryFilters,
} from '../lib/notification-filters';
import { mergeNotificationsUnique } from '../lib/notification-sort';
import { isNotificationRequestActive, toNotificationQueryParams } from './notification-query';
import {
  activeNotificationControllers,
  replaceNotificationController,
  resolveSessionContext,
} from './notification-session';
import type { NotificationStoreGetter, NotificationStoreSetter } from './notification-types';

function applyListPageSuccess(
  page: Awaited<ReturnType<typeof listNotifications>>,
  filters: NotificationsQueryFilters,
  set: NotificationStoreSetter,
): void {
  const sorted = mergeNotificationsUnique([], page.items, filters.sort);
  const isDefault = areNotificationFiltersDefault(filters);
  set((prev) => ({
    items: sorted,
    previewItems: isDefault ? sorted.slice(0, NOTIFICATION_PREVIEW_LIMIT) : prev.previewItems,
    nextCursor: page.nextCursor,
    total: page.total ?? null,
    listStatus: NOTIFICATION_LOAD_STATUS.READY,
    listErrorMessage: null,
  }));
}

export async function runListLoad(
  get: NotificationStoreGetter,
  set: NotificationStoreSetter,
): Promise<void> {
  const context = resolveSessionContext(get, set);
  if (context === null) {
    return;
  }
  activeNotificationControllers.more?.abort();
  activeNotificationControllers.more = null;
  const controller = replaceNotificationController('list');
  const requestId = get().listRequestId + 1;
  const filters = get().filters;
  const batchSize = readPageSizePreference(context.userId, LIST_COLLECTION.NOTIFICATIONS);
  set(() => ({
    listRequestId: requestId,
    batchSize,
    listStatus: NOTIFICATION_LOAD_STATUS.LOADING,
    listErrorMessage: null,
    isLoadingMore: false,
    loadMoreErrorMessage: null,
  }));
  try {
    const page = await listNotifications(toNotificationQueryParams(filters, batchSize), {
      signal: controller.signal,
    });
    if (isNotificationRequestActive(controller, context, requestId, get)) {
      applyListPageSuccess(page, filters, set);
    }
  } catch (error) {
    if (isNotificationRequestActive(controller, context, requestId, get)) {
      set(() => ({
        listStatus: NOTIFICATION_LOAD_STATUS.ERROR,
        listErrorMessage: getApiErrorMessage(error, API_ERROR_MESSAGES.GENERIC),
      }));
    }
  } finally {
    if (activeNotificationControllers.list === controller) {
      activeNotificationControllers.list = null;
    }
  }
}
