import { create } from 'zustand';
import type { NotificationItem } from '@/shared/api';
import type { ListPageSize } from '@/shared/config';
import {
  DEFAULT_NOTIFICATION_FILTERS,
  type NotificationsQueryFilters,
} from '../lib/notification-filters';
import { runMarkAllRead, runMarkNotificationRead } from './notification-actions';
import { runMarkSelectedRead } from './notification-batch-read';
import { runLoadMore } from './notification-load-more';
import { runListLoad } from './notification-loader';
import { runPreviewLoad, runUnreadCountSync } from './notification-preview-loader';
import {
  applyRealtimeNewNotification,
  applyRealtimeNotificationRead,
  applyRealtimeNotificationsReadAll,
  applyRealtimeNotificationsReadBatch,
} from './notification-realtime';
import {
  toggleSelectAllDisplayedIds,
  toggleSelectedNotificationId,
} from './notification-reconcile';
import {
  abortAllNotificationRequests,
  INITIAL_NOTIFICATION_SNAPSHOT,
} from './notification-session';
import type { NotificationActionResult, NotificationStoreSnapshot } from './notification-types';
import { applyBatchSizeUpdate, applyFilterUpdate } from './notification-updates';

type NotificationStoreState = NotificationStoreSnapshot & {
  syncUnreadCount: (options?: { silent?: boolean }) => Promise<void>;
  loadPreview: () => Promise<void>;
  loadInitialPage: () => Promise<void>;
  loadMore: () => Promise<void>;
  setBatchSize: (batchSize: ListPageSize) => Promise<void>;
  setFilters: (patch: Partial<NotificationsQueryFilters>) => Promise<void>;
  resetFilters: () => Promise<void>;
  toggleSelectionMode: () => void;
  toggleSelectNotification: (notificationId: number) => void;
  selectAllDisplayed: () => void;
  clearSelection: () => void;
  markRead: (notificationId: number) => Promise<NotificationActionResult>;
  markSelectedRead: () => Promise<NotificationActionResult>;
  markAllRead: () => Promise<NotificationActionResult>;
  handleRealtimeNew: (notification: NotificationItem) => boolean;
  handleRealtimeRead: (notificationId: number, readAt: Date) => void;
  handleRealtimeReadBatch: (notificationIds: number[], readAt: Date) => void;
  handleRealtimeReadAll: (readAt: Date) => void;
  clearActionError: () => void;
  reset: () => void;
};

export const useNotificationStore = create<NotificationStoreState>()((set, get) => ({
  ...INITIAL_NOTIFICATION_SNAPSHOT,
  loadToken: 0,
  listRequestId: 0,
  syncUnreadCount: ({ silent = true } = {}) => runUnreadCountSync({ silent }, get, set),
  loadPreview: () => runPreviewLoad(get, set),
  loadInitialPage: () => runListLoad(get, set),
  loadMore: () => runLoadMore(get, set),
  setBatchSize: (batchSize) => applyBatchSizeUpdate(batchSize, get, set),
  setFilters: (patch) => applyFilterUpdate(patch, get, set),
  resetFilters: () => get().setFilters(DEFAULT_NOTIFICATION_FILTERS),
  toggleSelectionMode: () =>
    set((prev) => ({
      isSelectionMode: !prev.isSelectionMode,
      selectedIds: [],
      actionErrorMessage: null,
    })),
  toggleSelectNotification: (notificationId) =>
    set((prev) => ({
      selectedIds: toggleSelectedNotificationId(prev.selectedIds, notificationId),
    })),
  selectAllDisplayed: () =>
    set((prev) => ({ selectedIds: toggleSelectAllDisplayedIds(prev.items, prev.selectedIds) })),
  clearSelection: () => set({ selectedIds: [] }),
  markRead: (notificationId) => runMarkNotificationRead(notificationId, get, set),
  markSelectedRead: () => runMarkSelectedRead(get, set),
  markAllRead: () => runMarkAllRead(get, set),
  handleRealtimeNew: (notification) => applyRealtimeNewNotification(notification, get, set),
  handleRealtimeRead: (notificationId, readAt) =>
    applyRealtimeNotificationRead(notificationId, readAt, get, set),
  handleRealtimeReadBatch: (notificationIds, readAt) =>
    applyRealtimeNotificationsReadBatch(notificationIds, readAt, get, set),
  handleRealtimeReadAll: (readAt) => applyRealtimeNotificationsReadAll(readAt, get, set),
  clearActionError: () => set({ actionErrorMessage: null }),
  reset: () => {
    abortAllNotificationRequests();
    set((prev) => ({
      ...INITIAL_NOTIFICATION_SNAPSHOT,
      loadToken: prev.loadToken + 1,
      listRequestId: prev.listRequestId + 1,
    }));
  },
}));

export function resetNotificationStore(): void {
  useNotificationStore.getState().reset();
}
