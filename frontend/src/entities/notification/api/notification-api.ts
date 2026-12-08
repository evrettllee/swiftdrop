import { z } from 'zod';
import {
  dateSchema,
  http,
  type HttpOptions,
  type NotificationItem,
  notificationItemSchema,
  NOTIFICATIONS_API_PATHS,
} from '@/shared/api';
import {
  NOTIFICATION_PERIOD_FILTER,
  type NotificationPeriodFilter,
  NOTIFICATION_READ_STATUS_FILTER,
  type NotificationReadStatusFilter,
  NOTIFICATION_SORT_OPTION,
  type NotificationSortOption,
} from '@/shared/config';
import { NOTIFICATION_PAGE_LIMIT } from '../config/notification-config';
import {
  NOTIFICATION_CATEGORY_ALL,
  type NotificationCategoryFilter,
} from '../lib/notification-filters';

export type UnreadNotificationsCountResponse = { unreadCount: number };
export type MarkSelectedNotificationsReadResponse = {
  updatedIds: number[];
  updatedCount: number;
  readAt: Date;
};
export type MarkAllNotificationsReadResponse = { updatedCount: number; readAt: Date };

export type NotificationsPage = {
  items: NotificationItem[];
  nextCursor: string | null;
  total?: number;
};

export const notificationsPageSchema = z.object({
  items: z.array(notificationItemSchema),
  nextCursor: z.string().nullable(),
  total: z.number().int().nonnegative().optional(),
});

export const unreadNotificationsCountSchema = z.object({
  unreadCount: z.number().int().nonnegative(),
});

export const markSelectedNotificationsReadSchema = z.object({
  updatedIds: z.array(z.number().int().positive()),
  updatedCount: z.number().int().nonnegative(),
  readAt: dateSchema,
});

export const markAllNotificationsReadSchema = z.object({
  updatedCount: z.number().int().nonnegative(),
  readAt: dateSchema,
});

export type ListNotificationsParams = {
  limit?: number;
  cursor?: string | null;
  status?: NotificationReadStatusFilter;
  category?: NotificationCategoryFilter;
  period?: NotificationPeriodFilter;
  sort?: NotificationSortOption;
  q?: string;
};

function appendFilterParams(search: URLSearchParams, params: ListNotificationsParams): void {
  if (params.status !== undefined && params.status !== NOTIFICATION_READ_STATUS_FILTER.ALL) {
    search.set('status', params.status);
  }
  if (params.category !== undefined && params.category !== NOTIFICATION_CATEGORY_ALL) {
    search.set('category', params.category);
  }
  if (params.period !== undefined && params.period !== NOTIFICATION_PERIOD_FILTER.ALL) {
    search.set('period', params.period);
  }
  if (params.sort !== undefined && params.sort !== NOTIFICATION_SORT_OPTION.NEWEST) {
    search.set('sort', params.sort);
  }
  const trimmedSearch = params.q?.trim() ?? '';
  if (trimmedSearch !== '') {
    search.set('q', trimmedSearch);
  }
}

export async function listNotifications(
  params: ListNotificationsParams = {},
  options: HttpOptions = {},
): Promise<NotificationsPage> {
  const search = new URLSearchParams();
  search.set('limit', String(params.limit ?? NOTIFICATION_PAGE_LIMIT));
  if (params.cursor !== undefined && params.cursor !== null && params.cursor !== '') {
    search.set('cursor', params.cursor);
  }
  appendFilterParams(search, params);
  const data = await http.get(`${NOTIFICATIONS_API_PATHS.ROOT}?${search.toString()}`, options);

  return notificationsPageSchema.parse(data);
}

export async function getUnreadNotificationsCount(
  options: HttpOptions = {},
): Promise<UnreadNotificationsCountResponse> {
  const data = await http.get(NOTIFICATIONS_API_PATHS.UNREAD_COUNT, options);

  return unreadNotificationsCountSchema.parse(data);
}

export async function markNotificationAsRead(notificationId: number): Promise<NotificationItem> {
  const data = await http.patch(NOTIFICATIONS_API_PATHS.markRead(notificationId));

  return notificationItemSchema.parse(data);
}

export async function markSelectedNotificationsAsRead(
  notificationIds: readonly number[],
): Promise<MarkSelectedNotificationsReadResponse> {
  const data = await http.patch(NOTIFICATIONS_API_PATHS.READ_SELECTED, { notificationIds });

  return markSelectedNotificationsReadSchema.parse(data);
}

export async function markAllNotificationsAsRead(): Promise<MarkAllNotificationsReadResponse> {
  const data = await http.patch(NOTIFICATIONS_API_PATHS.READ_ALL);

  return markAllNotificationsReadSchema.parse(data);
}
