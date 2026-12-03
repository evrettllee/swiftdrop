import {
  NOTIFICATION_PERIOD_FILTER,
  type NotificationPeriodFilter,
  NOTIFICATION_READ_STATUS_FILTER,
  NOTIFICATION_SORT_OPTION,
} from '../../src/shared/config/notifications';
import type { RawNotification } from './notifications-fixtures';

const PERIOD_OFFSETS_MS: Record<Exclude<NotificationPeriodFilter, 'all'>, number> = {
  [NOTIFICATION_PERIOD_FILTER.TODAY]: 24 * 60 * 60 * 1000,
  [NOTIFICATION_PERIOD_FILTER.DAYS_7]: 7 * 24 * 60 * 60 * 1000,
  [NOTIFICATION_PERIOD_FILTER.DAYS_30]: 30 * 24 * 60 * 60 * 1000,
};

export function filterStubItems(
  items: readonly RawNotification[],
  params: URLSearchParams,
): RawNotification[] {
  const status = params.get('status');
  const category = params.get('category');
  const period = params.get('period') as NotificationPeriodFilter | null;
  const sort = params.get('sort') ?? NOTIFICATION_SORT_OPTION.NEWEST;
  const query = params.get('q')?.trim().toLowerCase() ?? '';
  const digitsMatch = /(?:^|[\s#№])(\d{1,10})(?=$|[\s,.!?])/.exec(query);
  const minTimeMs =
    period !== null && period !== 'all' ? Date.now() - PERIOD_OFFSETS_MS[period] : null;

  const filtered = items.filter((item) => {
    if (status === NOTIFICATION_READ_STATUS_FILTER.UNREAD && item.isRead) {
      return false;
    }
    if (status === NOTIFICATION_READ_STATUS_FILTER.READ && !item.isRead) {
      return false;
    }
    if (category !== null && category !== '' && !category.split(',').includes(item.category)) {
      return false;
    }
    if (minTimeMs !== null && Date.parse(item.createdAt) < minTimeMs) {
      return false;
    }
    if (query !== '') {
      const textHit =
        item.title.toLowerCase().includes(query) || item.body.toLowerCase().includes(query);
      const refNum = digitsMatch ? Number(digitsMatch[1]) : null;
      const refHit =
        refNum !== null && (item.payload.orderId === refNum || item.payload.ticketId === refNum);
      return textHit || refHit;
    }
    return true;
  });

  return filtered.sort((left, right) => {
    const diff = Date.parse(left.createdAt) - Date.parse(right.createdAt);
    const idDiff = left.notificationId - right.notificationId;
    const asc = diff !== 0 ? diff : idDiff;
    return sort === NOTIFICATION_SORT_OPTION.OLDEST ? asc : -asc;
  });
}
