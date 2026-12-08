import type { NotificationCategory } from '@/common/enums/notification-category.enum';
import type { NotificationNavigationPayload } from '@/database/schema/notifications';
import type { NotificationItem } from '../types/notifications.types';

export type NotificationRow = {
  notificationId: number;
  userId: number;
  category: NotificationCategory;
  eventType: string;
  title: string;
  body: string;
  payload: NotificationNavigationPayload;
  createdAt: Date;
  readAt: Date | null;
};

export function toNotificationItem(row: NotificationRow): NotificationItem {
  return {
    notificationId: row.notificationId,
    category: row.category,
    eventType: row.eventType,
    title: row.title,
    body: row.body,
    payload: { ...row.payload },
    isRead: row.readAt !== null,
    createdAt: row.createdAt.toISOString(),
    readAt: row.readAt ? row.readAt.toISOString() : null,
  };
}
