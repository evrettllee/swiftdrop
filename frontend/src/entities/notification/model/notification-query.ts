import { listNotifications, type ListNotificationsParams } from '../api/notification-api';
import type { NotificationsQueryFilters } from '../lib/notification-filters';
import { isSessionContextValid } from './notification-session';
import type {
  NotificationStoreGetter,
  NotificationStoreSessionContext,
} from './notification-types';

export function toNotificationQueryParams(
  filters: NotificationsQueryFilters,
  limit: number,
  cursor?: string,
): ListNotificationsParams {
  const q = filters.search.trim();

  return {
    status: filters.status,
    category: filters.category,
    period: filters.period,
    sort: filters.sort,
    q: q === '' ? undefined : q,
    limit,
    cursor,
  };
}

export function isNotificationRequestActive(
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

export type NotificationPageLoader = typeof listNotifications;
