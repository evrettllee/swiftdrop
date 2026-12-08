import { getApiErrorMessage } from '@/shared/api';
import { markAllNotificationsAsRead, markNotificationAsRead } from '../api/notification-api';
import { NOTIFICATION_TEXTS } from '../config/notification-config';
import { runListLoad } from './notification-loader';
import { findNotificationItem, reconcileReadNotifications } from './notification-reconcile';
import {
  bumpUnreadMutationSeq,
  claimUnreadReadIds,
  isSessionContextValid,
  resolveSessionContext,
} from './notification-session';
import type {
  NotificationActionResult,
  NotificationStoreGetter,
  NotificationStoreSetter,
} from './notification-types';

function removePendingId(
  pendingReadIds: Readonly<Record<number, boolean>>,
  notificationId: number,
): Readonly<Record<number, boolean>> {
  const next = { ...pendingReadIds };
  delete next[notificationId];
  return next;
}

function commitMarkReadSuccess(
  notificationId: number,
  readAt: Date,
  get: NotificationStoreGetter,
  set: NotificationStoreSetter,
): NotificationActionResult {
  const claimedCount = claimUnreadReadIds([notificationId]).length;
  bumpUnreadMutationSeq();
  let shouldReload = false;

  set((prev) => {
    const currentItem = findNotificationItem(prev, notificationId);
    const shouldDecrement = claimedCount > 0 && (currentItem === undefined || !currentItem.isRead);
    const reconciled = reconcileReadNotifications(prev, new Set([notificationId]), readAt, 'ids');
    shouldReload = reconciled.shouldReloadList;
    return {
      ...reconciled.patch,
      unreadCount:
        prev.unreadCount === null
          ? null
          : Math.max(0, prev.unreadCount - (shouldDecrement ? 1 : 0)),
      pendingReadIds: removePendingId(prev.pendingReadIds, notificationId),
      actionErrorMessage: null,
    };
  });

  if (shouldReload) {
    void runListLoad(get, set);
  }
  return { ok: true, errorMessage: null };
}

export async function runMarkNotificationRead(
  notificationId: number,
  get: NotificationStoreGetter,
  set: NotificationStoreSetter,
): Promise<NotificationActionResult> {
  const context = resolveSessionContext(get, set);
  if (context === null) {
    return { ok: false, errorMessage: null };
  }
  if (findNotificationItem(get(), notificationId)?.isRead === true) {
    return { ok: true, errorMessage: null };
  }
  if (get().pendingReadIds[notificationId] === true) {
    return { ok: false, errorMessage: null };
  }
  set((prev) => ({
    actionErrorMessage: null,
    pendingReadIds: { ...prev.pendingReadIds, [notificationId]: true },
  }));
  try {
    const updated = await markNotificationAsRead(notificationId);
    if (!isSessionContextValid(context, get)) {
      return { ok: false, errorMessage: null };
    }
    return commitMarkReadSuccess(notificationId, updated.readAt ?? new Date(), get, set);
  } catch (error) {
    if (!isSessionContextValid(context, get)) {
      return { ok: false, errorMessage: null };
    }
    const errorMessage = getApiErrorMessage(error, NOTIFICATION_TEXTS.MARK_READ_ERROR);
    set((prev) => ({
      pendingReadIds: removePendingId(prev.pendingReadIds, notificationId),
      actionErrorMessage: errorMessage,
    }));
    return { ok: false, errorMessage };
  }
}

export async function runMarkAllRead(
  get: NotificationStoreGetter,
  set: NotificationStoreSetter,
): Promise<NotificationActionResult> {
  const context = resolveSessionContext(get, set);
  if (context === null || get().isMarkingAllRead) {
    return { ok: false, errorMessage: null };
  }
  set(() => ({ isMarkingAllRead: true, actionErrorMessage: null }));
  try {
    const result = await markAllNotificationsAsRead();
    if (!isSessionContextValid(context, get)) {
      return { ok: false, errorMessage: null };
    }
    bumpUnreadMutationSeq();
    let shouldReload = false;
    set((prev) => {
      const reconciled = reconcileReadNotifications(prev, new Set(), result.readAt, 'all');
      shouldReload = reconciled.shouldReloadList;
      return {
        ...reconciled.patch,
        unreadCount: 0,
        isMarkingAllRead: false,
        isSelectionMode: false,
        selectedIds: [],
        actionErrorMessage: null,
      };
    });
    if (shouldReload) {
      void runListLoad(get, set);
    }
    return { ok: true, errorMessage: null };
  } catch (error) {
    if (!isSessionContextValid(context, get)) {
      return { ok: false, errorMessage: null };
    }
    const errorMessage = getApiErrorMessage(error, NOTIFICATION_TEXTS.MARK_ALL_READ_ERROR);
    set(() => ({ isMarkingAllRead: false, actionErrorMessage: errorMessage }));
    return { ok: false, errorMessage };
  }
}
