import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { mapPageItems, paginate } from '@/common/database/paginate';
import type { CursorPage, ListPage } from '@/common/types/page.types';
import { describeError } from '@/common/utils/describe-error';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { notifications } from '@/database/schema';
import { SOCKET_EVENTS } from '@/modules/realtime/constants/socket-events.constants';
import { RealtimeEventsService } from '@/modules/realtime/services/realtime-events.service';
import { UserSettingsService } from '@/modules/users/services/user-settings.service';
import { NOTIFICATIONS_MESSAGES } from '../constants/notifications.constants';
import type { ListNotificationsDto } from '../dto/notifications.dto';
import { toNotificationItem } from '../mappers/notifications.mapper';
import type {
  CreateNotificationInput,
  MarkAllNotificationsReadResponse,
  NotificationItem,
  NotificationNewEvent,
  NotificationReadAllEvent,
  NotificationReadEvent,
  NotificationsPage,
  PublishedNotification,
} from '../types/notifications.types';
import {
  fetchUserNotificationRows,
  findMaxNotificationId,
  findUserNotificationById,
  insertNotificationRows,
  markAllUnreadNotificationsAsRead,
  markUnreadNotificationAsRead,
  readUnreadNotificationCount,
} from '../utils/notifications-queries';
import { NOTIFICATIONS_SORT } from '../utils/notifications-sort';
import {
  isRecipientAllowedForNotification,
  validateNotificationInput,
} from '../utils/notifications-validation';

function asCursorPage<T>(page: ListPage<T>): CursorPage<T> {
  if ('page' in page) {
    throw new Error('Notifications history is cursor-paged only');
  }

  return page;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly userSettings: UserSettingsService,
    private readonly realtime: RealtimeEventsService,
  ) {}

  async createInTx(
    tx: Transaction,
    input: CreateNotificationInput,
  ): Promise<PublishedNotification[]> {
    return this.createManyInTx(tx, [input]);
  }

  async createManyInTx(
    tx: Transaction,
    inputs: readonly CreateNotificationInput[],
  ): Promise<PublishedNotification[]> {
    if (inputs.length === 0) {
      return [];
    }

    const validated = inputs.map(validateNotificationInput);
    const prefsByUser = await this.userSettings.getEffectivePreferencesForUsers(
      validated.map((item) => item.userId),
      tx,
    );
    const allowed = validated.filter((item) =>
      isRecipientAllowedForNotification(prefsByUser.get(item.userId), item.category),
    );
    const inserted = await insertNotificationRows(tx, allowed);

    return inserted.map((row) => ({
      userId: row.userId,
      notification: toNotificationItem(row),
    }));
  }

  publish(pending: readonly PublishedNotification[]): void {
    for (const item of pending) {
      const event: NotificationNewEvent = { notification: item.notification };

      this.emitUserEvent(item.userId, SOCKET_EVENTS.NOTIFICATION_NEW, event);
    }
  }

  private emitUserEvent(userId: number, event: string, payload: unknown): void {
    try {
      this.realtime.toUser(userId, event, payload);
    } catch (error) {
      this.logger.warn(
        `Failed realtime notification ${event} for user ${userId}: ${describeError(error)}`,
      );
    }
  }

  async list(userId: number, query: ListNotificationsDto): Promise<NotificationsPage> {
    const ownerFilter = eq(notifications.userId, userId);
    const page = await paginate(query, {
      whitelist: NOTIFICATIONS_SORT.whitelist,
      idColumn: notifications.notificationId,
      where: ownerFilter,
      fetch: (options) => fetchUserNotificationRows(this.db, options),
      count: (where) => this.db.$count(notifications, where),
      maxId: (where) => findMaxNotificationId(this.db, where),
      idOf: (row) => row.notificationId,
    });

    return asCursorPage(
      mapPageItems(page, ({ sortValue: _sortValue, ...row }) => toNotificationItem(row)),
    );
  }

  unreadCount(userId: number): Promise<number> {
    return readUnreadNotificationCount(this.db, userId);
  }

  async markRead(userId: number, notificationId: number): Promise<NotificationItem> {
    const newlyRead = await markUnreadNotificationAsRead(this.db, userId, notificationId);

    if (newlyRead) {
      const item = toNotificationItem(newlyRead);

      if (item.readAt !== null) {
        const event: NotificationReadEvent = { notificationId, readAt: item.readAt };

        this.emitUserEvent(userId, SOCKET_EVENTS.NOTIFICATION_READ, event);
      }

      return item;
    }

    const existing = await findUserNotificationById(this.db, userId, notificationId);

    if (!existing) {
      throw new NotFoundException(NOTIFICATIONS_MESSAGES.NOT_FOUND);
    }

    return toNotificationItem(existing);
  }

  async markAllRead(userId: number): Promise<MarkAllNotificationsReadResponse> {
    const marked = await markAllUnreadNotificationsAsRead(this.db, userId);
    const readAt = (marked[0]?.readAt ?? new Date()).toISOString();
    const result: MarkAllNotificationsReadResponse = {
      updatedCount: marked.length,
      readAt,
    };

    if (marked.length > 0) {
      const event: NotificationReadAllEvent = result;

      this.emitUserEvent(userId, SOCKET_EVENTS.NOTIFICATION_READ_ALL, event);
    }

    return result;
  }
}
