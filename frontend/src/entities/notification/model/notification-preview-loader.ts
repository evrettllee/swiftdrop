import { getApiErrorMessage } from '@/shared/api';
import { getUnreadNotificationsCount, listNotifications } from '../api/notification-api';
import {
  NOTIFICATION_LOAD_STATUS,
  NOTIFICATION_PREVIEW_LIMIT,
  NOTIFICATION_TEXTS,
} from '../config/notification-config';
import { mergeNotificationsUnique } from '../lib/notification-sort';
import {
  activeNotificationControllers,
  getUnreadMutationSeq,
  isSessionContextValid,
  replaceNotificationController,
  resolveSessionContext,
} from './notification-session';
import type { NotificationStoreGetter, NotificationStoreSetter } from './notification-types';

const MAX_UNREAD_SYNC_RETRIES = 2;
let lastUnreadSyncSucceeded = false;

export function didLastUnreadSyncSucceed(): boolean {
  return lastUnreadSyncSucceeded;
}

export async function runUnreadCountSync(
  options: { silent: boolean },
  get: NotificationStoreGetter,
  set: NotificationStoreSetter,
  attempt = 0,
): Promise<void> {
  const context = resolveSessionContext(get, set);
  if (context === null) {
    lastUnreadSyncSucceeded = false;
    return;
  }
  const startSeq = getUnreadMutationSeq();
  const controller = replaceNotificationController('unread');
  try {
    const result = await getUnreadNotificationsCount({
      signal: controller.signal,
      skipAuthRetry: options.silent,
    });
    if (!controller.signal.aborted && isSessionContextValid(context, get)) {
      if (getUnreadMutationSeq() !== startSeq && attempt < MAX_UNREAD_SYNC_RETRIES) {
        await runUnreadCountSync(options, get, set, attempt + 1);
        return;
      }
      lastUnreadSyncSucceeded = true;
      set(() => ({ unreadCount: result.unreadCount }));
    }
  } catch {
    if (!controller.signal.aborted) {
      lastUnreadSyncSucceeded = false;
    }
    return;
  } finally {
    if (activeNotificationControllers.unread === controller) {
      activeNotificationControllers.unread = null;
    }
  }
}

export async function runPreviewLoad(
  get: NotificationStoreGetter,
  set: NotificationStoreSetter,
): Promise<void> {
  const context = resolveSessionContext(get, set);
  if (context === null) {
    return;
  }
  const controller = replaceNotificationController('preview');
  set(() => ({ previewStatus: NOTIFICATION_LOAD_STATUS.LOADING, previewErrorMessage: null }));
  try {
    const page = await listNotifications(
      { limit: NOTIFICATION_PREVIEW_LIMIT },
      { signal: controller.signal },
    );
    if (!controller.signal.aborted && isSessionContextValid(context, get)) {
      const sorted = mergeNotificationsUnique([], page.items).slice(0, NOTIFICATION_PREVIEW_LIMIT);
      set(() => ({
        previewItems: sorted,
        previewStatus: NOTIFICATION_LOAD_STATUS.READY,
        previewErrorMessage: null,
      }));
    }
  } catch (error) {
    if (!controller.signal.aborted && isSessionContextValid(context, get)) {
      set(() => ({
        previewStatus: NOTIFICATION_LOAD_STATUS.ERROR,
        previewErrorMessage: getApiErrorMessage(error, NOTIFICATION_TEXTS.LOAD_ERROR),
      }));
    }
  } finally {
    if (activeNotificationControllers.preview === controller) {
      activeNotificationControllers.preview = null;
    }
  }
}
