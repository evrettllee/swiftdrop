import { getApiErrorMessage } from '@/shared/api';
import { markSelectedNotificationsAsRead } from '../api/notification-api';
import { NOTIFICATION_BATCH_READ_MAX, NOTIFICATION_TEXTS } from '../config/notification-config';
import { runListLoad } from './notification-loader';
import { reconcileReadNotifications } from './notification-reconcile';
import {
  bumpUnreadMutationSeq,
  claimUnreadReadIds,
  isSessionContextValid,
  resolveSessionContext,
} from './notification-session';
import type {
  NotificationActionResult,
  NotificationStoreGetter,
  NotificationStoreSessionContext,
  NotificationStoreSetter,
} from './notification-types';

async function submitBatchReadChunks(
  targetIds: readonly number[],
  context: NotificationStoreSessionContext,
  get: NotificationStoreGetter,
): Promise<{ updatedIds: number[]; readAt: Date } | null> {
  const updatedIds: number[] = [];
  let readAt = new Date();

  for (let offset = 0; offset < targetIds.length; offset += NOTIFICATION_BATCH_READ_MAX) {
    const chunk = targetIds.slice(offset, offset + NOTIFICATION_BATCH_READ_MAX);
    const response = await markSelectedNotificationsAsRead(chunk);
    if (!isSessionContextValid(context, get)) {
      return null;
    }
    updatedIds.push(...response.updatedIds);
    readAt = response.readAt;
  }

  return { updatedIds, readAt };
}

export async function runMarkSelectedRead(
  get: NotificationStoreGetter,
  set: NotificationStoreSetter,
): Promise<NotificationActionResult> {
  const context = resolveSessionContext(get, set);
  const targetIds = [...new Set(get().selectedIds)];
  if (context === null || get().isMarkingSelectedRead || targetIds.length === 0) {
    return { ok: false, errorMessage: null };
  }
  set(() => ({ isMarkingSelectedRead: true, actionErrorMessage: null }));
  try {
    const submitted = await submitBatchReadChunks(targetIds, context, get);
    if (submitted === null) {
      return { ok: false, errorMessage: null };
    }
    const claimedCount = claimUnreadReadIds(submitted.updatedIds).length;
    bumpUnreadMutationSeq();
    const updatedSet = new Set(submitted.updatedIds);
    let shouldReload = false;
    set((prev) => {
      const reconciled = reconcileReadNotifications(prev, updatedSet, submitted.readAt, 'ids');
      shouldReload = reconciled.shouldReloadList;
      return {
        ...reconciled.patch,
        unreadCount:
          prev.unreadCount === null ? null : Math.max(0, prev.unreadCount - claimedCount),
        isMarkingSelectedRead: false,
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
    const errorMessage = getApiErrorMessage(error, NOTIFICATION_TEXTS.MARK_SELECTED_READ_ERROR);
    set(() => ({ isMarkingSelectedRead: false, actionErrorMessage: errorMessage }));
    return { ok: false, errorMessage };
  }
}
