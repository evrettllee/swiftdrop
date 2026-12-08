import { Inject, Injectable, Logger } from '@nestjs/common';
import type { RoleName } from '@/common/enums/role.enum';
import { mapPageItems, paginate } from '@/common/database/paginate';
import type { CursorPage, ListPage } from '@/common/types/page.types';
import { describeError } from '@/common/utils/describe-error';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { notifications } from '@/database/schema';
import { SOCKET_EVENTS } from '@/modules/realtime/constants/socket-events.constants';
import { RealtimeEventsService } from '@/modules/realtime/services/realtime-events.service';
import { UserSettingsService } from '@/modules/users/services/user-settings.service';
import type {
  ListNotificationsDto,
  MarkSelectedNotificationsReadDto,
} from '../dto/notifications.dto';
import { toNotificationItem } from '../mappers/notifications.mapper';
import type {
  CreateNotificationInput,
  MarkAllNotificationsReadResponse,
  MarkSelectedNotificationsReadResponse,
  NotificationItem,
  NotificationNewEvent,
  NotificationsPage,
  PublishedNotification,
} from '../types/notifications.types';
import { buildNotificationsWhere } from '../utils/notifications-filters';
import {
  fetchUserNotificationRows,
  findMaxNotificationId,
  insertNotificationRows,
  readUnreadNotificationCount,
} from '../utils/notifications-queries';
import {
  markAllNotificationsReadWithSync,
  markNotificationReadWithSync,
  markSelectedNotificationsReadWithSync,
} from '../utils/notifications-read';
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

  async list(
    userId: number,
    query: ListNotificationsDto,
    role?: RoleName,
  ): Promise<NotificationsPage> {
    const where = buildNotificationsWhere(userId, query, role);
    const page = await paginate(query, {
      whitelist: NOTIFICATIONS_SORT.whitelist,
      idColumn: notifications.notificationId,
      where,
      fetch: (options) => fetchUserNotificationRows(this.db, options),
      count: (filter) => this.db.$count(notifications, filter),
      maxId: (filter) => findMaxNotificationId(this.db, filter),
      idOf: (row) => row.notificationId,
    });

    return asCursorPage(
      mapPageItems(page, ({ sortValue: _sortValue, ...row }) => toNotificationItem(row)),
    );
  }

  unreadCount(userId: number, role?: RoleName): Promise<number> {
    return readUnreadNotificationCount(this.db, userId, role);
  }

  markRead(userId: number, notificationId: number): Promise<NotificationItem> {
    return markNotificationReadWithSync(
      this.db,
      (targetUserId, event, payload) => this.emitUserEvent(targetUserId, event, payload),
      userId,
      notificationId,
    );
  }

  markSelectedRead(
    userId: number,
    dto: MarkSelectedNotificationsReadDto,
  ): Promise<MarkSelectedNotificationsReadResponse> {
    return markSelectedNotificationsReadWithSync(
      this.db,
      (targetUserId, event, payload) => this.emitUserEvent(targetUserId, event, payload),
      userId,
      dto,
    );
  }

  markAllRead(userId: number, role?: RoleName): Promise<MarkAllNotificationsReadResponse> {
    return markAllNotificationsReadWithSync(
      this.db,
      (targetUserId, event, payload) => this.emitUserEvent(targetUserId, event, payload),
      userId,
      role,
    );
  }
}
