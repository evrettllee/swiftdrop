import type { NotificationItem } from '@/shared/api';
import type { ListPageSize } from '@/shared/config';
import type { NotificationLoadStatus } from '../config/notification-config';
import type { NotificationsQueryFilters } from '../lib/notification-filters';

export type NotificationActionResult = {
  ok: boolean;
  errorMessage: string | null;
};

export type NotificationStoreSnapshot = {
  ownerUserId: number | null;
  unreadCount: number | null;
  previewItems: NotificationItem[];
  previewStatus: NotificationLoadStatus;
  previewErrorMessage: string | null;
  items: NotificationItem[];
  nextCursor: string | null;
  total: number | null;
  batchSize: ListPageSize;
  filters: NotificationsQueryFilters;
  listStatus: NotificationLoadStatus;
  listErrorMessage: string | null;
  isLoadingMore: boolean;
  loadMoreErrorMessage: string | null;
  isMarkingAllRead: boolean;
  isMarkingSelectedRead: boolean;
  isSelectionMode: boolean;
  selectedIds: number[];
  pendingReadIds: Readonly<Record<number, boolean>>;
  actionErrorMessage: string | null;
  loadToken: number;
  listRequestId: number;
};

export type NotificationStoreSetter = (
  updater: (state: NotificationStoreSnapshot) => Partial<NotificationStoreSnapshot>,
) => void;

export type NotificationStoreGetter = () => NotificationStoreSnapshot;

export type NotificationStoreSessionContext = {
  userId: number;
  epoch: number;
  token: number;
};
