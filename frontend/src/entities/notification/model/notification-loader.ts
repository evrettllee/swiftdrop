import { API_ERROR_MESSAGES, getApiErrorMessage } from '@/shared/api';
import { listNotifications, type ListNotificationsParams } from '../api/notification-api';
import {
  NOTIFICATION_LOAD_STATUS,
  NOTIFICATION_PAGE_LIMIT,
  NOTIFICATION_PREVIEW_LIMIT,
  NOTIFICATION_TEXTS,
} from '../config/notification-config';
import {
  areNotificationFiltersDefault,
  type NotificationsQueryFilters,
} from '../lib/notification-filters';
import { mergeNotificationsUnique } from '../lib/notification-sort';
import {
  activeNotificationControllers,
  isSessionContextValid,
  replaceNotificationController,
  resolveSessionContext,
} from './notification-session';
import type {
  NotificationStoreGetter,
  NotificationStoreSessionContext,
  NotificationStoreSetter,
} from './notification-types';

function toQueryParams(
  filters: NotificationsQueryFilters,
  cursor?: string,
): ListNotificationsParams {
  return {
    limit: NOTIFICATION_PAGE_LIMIT,
    cursor,
    status: filters.status,
    category: filters.category,
    period: filters.period,
    sort: filters.sort,
    q: filters.search,
  };
}

function isRequestActive(
  controller: AbortController,
  context: NotificationStoreSessionContext,
  requestId: number,
  get: NotificationStoreGetter,
): boolean {
  return (
    !controller.signal.aborted &&
    isSessionContextValid(context, get) &&
    get().listRequestId === requestId
  );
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
  set(() => ({
    listRequestId: requestId,
    listStatus: NOTIFICATION_LOAD_STATUS.LOADING,
    listErrorMessage: null,
    isLoadingMore: false,
    loadMoreErrorMessage: null,
  }));
  try {
    const page = await listNotifications(toQueryParams(filters), { signal: controller.signal });
    if (!isRequestActive(controller, context, requestId, get)) {
      return;
    }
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
  } catch (error) {
    if (isRequestActive(controller, context, requestId, get)) {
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

export async function runLoadMore(
  get: NotificationStoreGetter,
  set: NotificationStoreSetter,
): Promise<void> {
  const state = get();
  if (
    state.isLoadingMore ||
    state.listStatus === NOTIFICATION_LOAD_STATUS.LOADING ||
    state.nextCursor === null
  ) {
    return;
  }
  const context = resolveSessionContext(get, set);
  if (context === null) {
    return;
  }
  const { nextCursor: cursor, filters, listRequestId: requestId } = state;
  const controller = replaceNotificationController('more');
  set(() => ({ isLoadingMore: true, loadMoreErrorMessage: null }));
  try {
    const page = await listNotifications(toQueryParams(filters, cursor), {
      signal: controller.signal,
    });
    if (isRequestActive(controller, context, requestId, get)) {
      set((prev) => ({
        items: mergeNotificationsUnique(prev.items, page.items, filters.sort),
        nextCursor: page.nextCursor,
        total: page.total ?? prev.total,
        isLoadingMore: false,
        loadMoreErrorMessage: null,
      }));
    }
  } catch (error) {
    if (isRequestActive(controller, context, requestId, get)) {
      set(() => ({
        isLoadingMore: false,
        loadMoreErrorMessage: getApiErrorMessage(error, NOTIFICATION_TEXTS.LOAD_ERROR),
      }));
    }
  } finally {
    if (activeNotificationControllers.more === controller) {
      activeNotificationControllers.more = null;
    }
  }
}
