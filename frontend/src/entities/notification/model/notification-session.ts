import { DEFAULT_LIST_PAGE_SIZE, LIST_COLLECTION } from '@/shared/config';
import { readPageSizePreference } from '@/shared/lib/list-params';
import { useAuthStore } from '@/shared/session';
import { NOTIFICATION_LOAD_STATUS } from '../config/notification-config';
import { DEFAULT_NOTIFICATION_FILTERS } from '../lib/notification-filters';
import type {
  NotificationStoreGetter,
  NotificationStoreSessionContext,
  NotificationStoreSetter,
  NotificationStoreSnapshot,
} from './notification-types';

type ActiveControllers = {
  unread: AbortController | null;
  preview: AbortController | null;
  list: AbortController | null;
  more: AbortController | null;
};

export const activeNotificationControllers: ActiveControllers = {
  unread: null,
  preview: null,
  list: null,
  more: null,
};

export const INITIAL_NOTIFICATION_SNAPSHOT: Omit<
  NotificationStoreSnapshot,
  'loadToken' | 'listRequestId'
> = {
  ownerUserId: null,
  unreadCount: null,
  previewItems: [],
  previewStatus: NOTIFICATION_LOAD_STATUS.IDLE,
  previewErrorMessage: null,
  items: [],
  nextCursor: null,
  total: null,
  batchSize: DEFAULT_LIST_PAGE_SIZE,
  filters: DEFAULT_NOTIFICATION_FILTERS,
  listStatus: NOTIFICATION_LOAD_STATUS.IDLE,
  listErrorMessage: null,
  isLoadingMore: false,
  loadMoreErrorMessage: null,
  isMarkingAllRead: false,
  isMarkingSelectedRead: false,
  isSelectionMode: false,
  selectedIds: [],
  pendingReadIds: {},
  actionErrorMessage: null,
};

const MAX_ACKNOWLEDGED_READ_IDS = 500;
const acknowledgedReadIds = new Set<number>();
let unreadMutationSeq = 0;

export function bumpUnreadMutationSeq(): number {
  unreadMutationSeq += 1;
  return unreadMutationSeq;
}

export function getUnreadMutationSeq(): number {
  return unreadMutationSeq;
}

export function claimUnreadReadIds(ids: readonly number[]): number[] {
  const claimed: number[] = [];

  for (const id of ids) {
    if (!acknowledgedReadIds.has(id)) {
      acknowledgedReadIds.add(id);
      claimed.push(id);
    }
  }

  while (acknowledgedReadIds.size > MAX_ACKNOWLEDGED_READ_IDS) {
    const oldest = acknowledgedReadIds.values().next().value;
    if (oldest === undefined) {
      break;
    }
    acknowledgedReadIds.delete(oldest);
  }

  return claimed;
}

export function abortAllNotificationRequests(): void {
  activeNotificationControllers.unread?.abort();
  activeNotificationControllers.preview?.abort();
  activeNotificationControllers.list?.abort();
  activeNotificationControllers.more?.abort();
  activeNotificationControllers.unread = null;
  activeNotificationControllers.preview = null;
  activeNotificationControllers.list = null;
  activeNotificationControllers.more = null;
  acknowledgedReadIds.clear();
  bumpUnreadMutationSeq();
}

export function abortListPaginationRequests(): void {
  activeNotificationControllers.list?.abort();
  activeNotificationControllers.more?.abort();
  activeNotificationControllers.list = null;
  activeNotificationControllers.more = null;
}

export function replaceNotificationController(key: keyof ActiveControllers): AbortController {
  activeNotificationControllers[key]?.abort();
  const next = new AbortController();
  activeNotificationControllers[key] = next;
  return next;
}

export function isSessionContextValid(
  context: NotificationStoreSessionContext,
  get: NotificationStoreGetter,
): boolean {
  const auth = useAuthStore.getState();
  return (
    auth.sessionEpoch === context.epoch &&
    auth.user?.userId === context.userId &&
    get().loadToken === context.token
  );
}

export function resolveSessionContext(
  get: NotificationStoreGetter,
  set: NotificationStoreSetter,
): NotificationStoreSessionContext | null {
  const auth = useAuthStore.getState();
  if (auth.user === null) {
    return null;
  }
  const current = get();
  if (current.ownerUserId !== auth.user.userId) {
    abortAllNotificationRequests();
    const nextToken = current.loadToken + 1;
    set(() => ({
      ...INITIAL_NOTIFICATION_SNAPSHOT,
      ownerUserId: auth.user?.userId ?? null,
      batchSize: readPageSizePreference(auth.user?.userId ?? null, LIST_COLLECTION.NOTIFICATIONS),
      loadToken: nextToken,
      listRequestId: current.listRequestId + 1,
    }));
    return { userId: auth.user.userId, epoch: auth.sessionEpoch, token: nextToken };
  }
  return { userId: auth.user.userId, epoch: auth.sessionEpoch, token: current.loadToken };
}
