import type { NotificationItem } from '@/shared/api';
import {
  type NotificationCategory,
  NOTIFICATION_PERIOD_FILTER,
  type NotificationPeriodFilter,
  NOTIFICATION_READ_STATUS_FILTER,
  type NotificationReadStatusFilter,
  NOTIFICATION_SORT_OPTION,
  type NotificationSortOption,
} from '@/shared/config';
import { calendarToday, shiftCalendarDate } from '@/shared/lib/calendar';
import type { Role } from '@/shared/session';
import { isNotificationCategoryAllowedForRole } from '../config/notification-config';

export const NOTIFICATION_CATEGORY_ALL = 'all';
export type NotificationCategoryFilter = typeof NOTIFICATION_CATEGORY_ALL | NotificationCategory;

export type NotificationsQueryFilters = {
  status: NotificationReadStatusFilter;
  category: NotificationCategoryFilter;
  period: NotificationPeriodFilter;
  sort: NotificationSortOption;
  search: string;
};

export const DEFAULT_NOTIFICATION_FILTERS: NotificationsQueryFilters = {
  status: NOTIFICATION_READ_STATUS_FILTER.ALL,
  category: NOTIFICATION_CATEGORY_ALL,
  period: NOTIFICATION_PERIOD_FILTER.ALL,
  sort: NOTIFICATION_SORT_OPTION.NEWEST,
  search: '',
};

const PERIOD_DAY_OFFSETS: Record<
  Exclude<NotificationPeriodFilter, typeof NOTIFICATION_PERIOD_FILTER.ALL>,
  number
> = {
  [NOTIFICATION_PERIOD_FILTER.TODAY]: 0,
  [NOTIFICATION_PERIOD_FILTER.DAYS_7]: 6,
  [NOTIFICATION_PERIOD_FILTER.DAYS_30]: 29,
};

const REFERENCE_TOKEN_PATTERN = /(?:^|[\s#№])(\d{1,10})(?=$|[\s,.!?])/;

export function areNotificationFiltersDefault(filters: NotificationsQueryFilters): boolean {
  return (
    filters.status === DEFAULT_NOTIFICATION_FILTERS.status &&
    filters.category === DEFAULT_NOTIFICATION_FILTERS.category &&
    filters.period === DEFAULT_NOTIFICATION_FILTERS.period &&
    filters.sort === DEFAULT_NOTIFICATION_FILTERS.sort &&
    filters.search.trim() === ''
  );
}

export function countActiveNotificationFilters(filters: NotificationsQueryFilters): number {
  let count = 0;
  if (filters.status !== DEFAULT_NOTIFICATION_FILTERS.status) {
    count += 1;
  }
  if (filters.category !== DEFAULT_NOTIFICATION_FILTERS.category) {
    count += 1;
  }
  if (filters.period !== DEFAULT_NOTIFICATION_FILTERS.period) {
    count += 1;
  }
  if (filters.sort !== DEFAULT_NOTIFICATION_FILTERS.sort) {
    count += 1;
  }
  if (filters.search.trim() !== '') {
    count += 1;
  }
  return count;
}

export function serializeNotificationFilters(filters: NotificationsQueryFilters): string {
  return JSON.stringify({
    ...filters,
    search: filters.search.trim(),
  });
}

export function compareNotifications(
  left: NotificationItem,
  right: NotificationItem,
  sort: NotificationSortOption = NOTIFICATION_SORT_OPTION.NEWEST,
): number {
  const timeDiff = left.createdAt.getTime() - right.createdAt.getTime();
  const idDiff = left.notificationId - right.notificationId;
  const order = timeDiff !== 0 ? timeDiff : idDiff;

  return sort === NOTIFICATION_SORT_OPTION.OLDEST ? order : -order;
}

function matchesSearchFilter(notification: NotificationItem, rawSearch: string): boolean {
  const trimmed = rawSearch.trim();
  if (trimmed === '') {
    return true;
  }
  const needle = trimmed.toLowerCase();
  if (
    notification.title.toLowerCase().includes(needle) ||
    notification.body.toLowerCase().includes(needle)
  ) {
    return true;
  }
  const match = REFERENCE_TOKEN_PATTERN.exec(trimmed);
  if (match === null) {
    return false;
  }
  const idNum = Number(match[1]);
  return notification.payload.orderId === idNum || notification.payload.ticketId === idNum;
}

export function doesNotificationMatchFilters(
  notification: NotificationItem,
  filters: NotificationsQueryFilters,
  role: Role,
  now: Date = new Date(),
): boolean {
  if (!isNotificationCategoryAllowedForRole(role, notification.category)) {
    return false;
  }
  if (filters.status === NOTIFICATION_READ_STATUS_FILTER.UNREAD && notification.isRead) {
    return false;
  }
  if (filters.status === NOTIFICATION_READ_STATUS_FILTER.READ && !notification.isRead) {
    return false;
  }
  if (
    filters.category !== NOTIFICATION_CATEGORY_ALL &&
    notification.category !== filters.category
  ) {
    return false;
  }
  if (filters.period !== NOTIFICATION_PERIOD_FILTER.ALL) {
    const startDay = shiftCalendarDate(calendarToday(now), -PERIOD_DAY_OFFSETS[filters.period]);
    if (calendarToday(notification.createdAt) < startDay) {
      return false;
    }
  }
  return matchesSearchFilter(notification, filters.search);
}
