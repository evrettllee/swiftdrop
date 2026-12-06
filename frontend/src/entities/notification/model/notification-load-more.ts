import { getApiErrorMessage } from '@/shared/api';
import { listNotifications } from '../api/notification-api';
import { NOTIFICATION_LOAD_STATUS, NOTIFICATION_TEXTS } from '../config/notification-config';
import { mergeNotificationsUnique } from '../lib/notification-sort';
import { isNotificationRequestActive, toNotificationQueryParams } from './notification-query';
import {
  activeNotificationControllers,
  replaceNotificationController,
  resolveSessionContext,
} from './notification-session';
import type { NotificationStoreGetter, NotificationStoreSetter } from './notification-types';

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
  const { nextCursor: cursor, filters, batchSize, listRequestId: requestId } = state;
  const controller = replaceNotificationController('more');
  set(() => ({ isLoadingMore: true, loadMoreErrorMessage: null }));
  try {
    const page = await listNotifications(toNotificationQueryParams(filters, batchSize, cursor), {
      signal: controller.signal,
    });
    if (isNotificationRequestActive(controller, context, requestId, get)) {
      set((prev) => ({
        items: mergeNotificationsUnique(prev.items, page.items, filters.sort),
        nextCursor: page.nextCursor,
        total: page.total ?? prev.total,
        isLoadingMore: false,
        loadMoreErrorMessage: null,
      }));
    }
  } catch (error) {
    if (isNotificationRequestActive(controller, context, requestId, get)) {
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
