import { NotFoundException } from '@nestjs/common';
import type { RoleName } from '@/common/enums/role.enum';
import type { Database } from '@/database/database.module';
import { SOCKET_EVENTS } from '@/modules/realtime/constants/socket-events.constants';
import { NOTIFICATIONS_MESSAGES } from '../constants/notifications.constants';
import type { MarkSelectedNotificationsReadDto } from '../dto/notifications.dto';
import { toNotificationItem } from '../mappers/notifications.mapper';
import type {
  MarkAllNotificationsReadResponse,
  MarkSelectedNotificationsReadResponse,
  NotificationItem,
  NotificationReadAllEvent,
  NotificationReadBatchEvent,
  NotificationReadEvent,
} from '../types/notifications.types';
import {
  markAllUnreadNotificationsAsRead,
  markSelectedUnreadNotificationsAsRead,
  markUnreadNotificationAsRead,
} from './notifications-mutations';
import { findUserNotificationById } from './notifications-queries';

type EmitUserNotificationEvent = (userId: number, event: string, payload: unknown) => void;

export async function markNotificationReadWithSync(
  db: Database,
  emitUserEvent: EmitUserNotificationEvent,
  userId: number,
  notificationId: number,
): Promise<NotificationItem> {
  const newlyRead = await markUnreadNotificationAsRead(db, userId, notificationId);

  if (newlyRead) {
    const item = toNotificationItem(newlyRead);

    if (item.readAt !== null) {
      const event: NotificationReadEvent = { notificationId, readAt: item.readAt };

      emitUserEvent(userId, SOCKET_EVENTS.NOTIFICATION_READ, event);
    }

    return item;
  }

  const existing = await findUserNotificationById(db, userId, notificationId);

  if (!existing) {
    throw new NotFoundException(NOTIFICATIONS_MESSAGES.NOT_FOUND);
  }

  return toNotificationItem(existing);
}

export async function markSelectedNotificationsReadWithSync(
  db: Database,
  emitUserEvent: EmitUserNotificationEvent,
  userId: number,
  dto: MarkSelectedNotificationsReadDto,
): Promise<MarkSelectedNotificationsReadResponse> {
  const marked = await markSelectedUnreadNotificationsAsRead(db, userId, dto.notificationIds);
  const readAt = (marked[0]?.readAt ?? new Date()).toISOString();
  const updatedIds = marked.map((row) => row.notificationId);
  const result: MarkSelectedNotificationsReadResponse = {
    updatedIds,
    updatedCount: updatedIds.length,
    readAt,
  };

  if (updatedIds.length > 0) {
    const event: NotificationReadBatchEvent = {
      notificationIds: updatedIds,
      readAt,
    };

    emitUserEvent(userId, SOCKET_EVENTS.NOTIFICATION_READ_BATCH, event);
  }

  return result;
}

export async function markAllNotificationsReadWithSync(
  db: Database,
  emitUserEvent: EmitUserNotificationEvent,
  userId: number,
  role?: RoleName,
): Promise<MarkAllNotificationsReadResponse> {
  const marked = await markAllUnreadNotificationsAsRead(db, userId, role);
  const readAt = (marked[0]?.readAt ?? new Date()).toISOString();
  const result: MarkAllNotificationsReadResponse = {
    updatedCount: marked.length,
    readAt,
  };

  if (marked.length > 0) {
    const event: NotificationReadAllEvent = result;

    emitUserEvent(userId, SOCKET_EVENTS.NOTIFICATION_READ_ALL, event);
  }

  return result;
}
