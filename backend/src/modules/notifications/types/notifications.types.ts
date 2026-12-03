import type { NotificationCategory } from '@/common/enums/notification-category.enum';
import type { NotificationEventType } from '@/common/enums/notification-event-type.enum';
import type { CursorPage } from '@/common/types/page.types';
import type { NotificationNavigationPayload } from '@/database/schema/notifications';

export type NotificationItem = {
  notificationId: number;
  category: NotificationCategory;
  eventType: string;
  title: string;
  body: string;
  payload: NotificationNavigationPayload;
  isRead: boolean;
  createdAt: string;
  readAt: string | null;
};

export type NotificationsPage = CursorPage<NotificationItem>;

export type UnreadNotificationsCountResponse = {
  unreadCount: number;
};

export type MarkAllNotificationsReadResponse = {
  updatedCount: number;
  readAt: string;
};

export type MarkSelectedNotificationsReadResponse = {
  updatedIds: number[];
  updatedCount: number;
  readAt: string;
};

export type CreateNotificationInput = {
  userId: number;
  category: NotificationCategory;
  eventType: NotificationEventType;
  title: string;
  body: string;
  payload?: NotificationNavigationPayload;
  eventKey: string;
};

export type PublishedNotification = {
  userId: number;
  notification: NotificationItem;
};

export type NotificationNewEvent = {
  notification: NotificationItem;
};

export type NotificationReadEvent = {
  notificationId: number;
  readAt: string;
};

export type NotificationReadBatchEvent = {
  notificationIds: number[];
  readAt: string;
};

export type NotificationReadAllEvent = {
  updatedCount: number;
  readAt: string;
};
