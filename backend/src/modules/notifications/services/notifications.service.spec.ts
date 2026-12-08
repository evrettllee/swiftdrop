import { NotFoundException } from '@nestjs/common';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ROLE } from '@/common/enums/role.enum';
import type { Database } from '@/database/database.module';
import { SOCKET_EVENTS } from '@/modules/realtime/constants/socket-events.constants';
import type { RealtimeEventsService } from '@/modules/realtime/services/realtime-events.service';
import type { UserSettingsService } from '@/modules/users/services/user-settings.service';
import type { EffectiveUserNotificationPreferences } from '@/modules/users/types/user-settings.types';
import { queueDatabase } from '@test/support/queue-database';
import { NotificationsService } from './notifications.service';

const NOW = new Date('2026-11-29T12:00:00.000Z');

describe('NotificationsService', () => {
  function setup(rows: unknown[][], prefsMap: Map<number, EffectiveUserNotificationPreferences>) {
    const fake = queueDatabase(rows);
    const getEffectivePreferencesForUsers = jest.fn().mockResolvedValue(prefsMap);
    const settings = { getEffectivePreferencesForUsers } as unknown as UserSettingsService;
    const toUser = jest.fn();
    const realtime = { toUser } as unknown as RealtimeEventsService;
    const service = new NotificationsService(fake.db as Database, settings, realtime);

    return { fake, service, toUser, getEffectivePreferencesForUsers };
  }

  it('should persist enabled categories, skip disabled/incompatible recipients, and bypass security preference', async () => {
    const prefs = new Map<number, EffectiveUserNotificationPreferences>([
      [
        1,
        {
          userId: 1,
          role: ROLE.CLIENT,
          notifications: {
            orders: true,
            payments: true,
            chat: false,
            support: true,
            security: true,
          },
          soundEnabled: false,
        },
      ],
      [
        2,
        {
          userId: 2,
          role: ROLE.MANAGER,
          notifications: { orders: true, support: true, operations: true, security: true },
          soundEnabled: true,
        },
      ],
    ]);
    const insertedRow = {
      notificationId: 101,
      userId: 1,
      category: NOTIFICATION_CATEGORY.SECURITY,
      eventType: NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_CHANGED,
      title: 'Пароль изменён',
      body: 'Пароль вашего аккаунта был изменён',
      payload: { section: 'security' },
      createdAt: NOW,
      readAt: null,
    };
    const { fake, service, toUser } = setup([[insertedRow]], prefs);

    const pending = await service.createManyInTx(fake.tx, [
      {
        userId: 1,
        category: NOTIFICATION_CATEGORY.CHAT,
        eventType: NOTIFICATION_EVENT_TYPE.ORDER_CHAT_MESSAGE,
        title: 'Новое сообщение',
        body: 'Сообщение в заказе #5',
        payload: { orderId: 5 },
        eventKey: 'chat_message:10',
      },
      {
        userId: 2,
        category: NOTIFICATION_CATEGORY.REVIEWS,
        eventType: NOTIFICATION_EVENT_TYPE.REVIEW_RECEIVED,
        title: 'Новый отзыв',
        body: 'Отзыв',
        eventKey: 'review_received:1',
      },
      {
        userId: 99,
        category: NOTIFICATION_CATEGORY.SECURITY,
        eventType: NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_CHANGED,
        title: 'Пароль изменён',
        body: 'Пароль изменён',
        eventKey: 'security:99',
      },
      {
        userId: 1,
        category: NOTIFICATION_CATEGORY.SECURITY,
        eventType: NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_CHANGED,
        title: 'Пароль изменён',
        body: 'Пароль вашего аккаунта был изменён',
        payload: { section: 'security' },
        eventKey: 'security:1',
      },
    ]);

    expect(pending).toHaveLength(1);
    expect(pending[0].userId).toBe(1);
    expect(pending[0].notification.isRead).toBe(false);
    expect(toUser).not.toHaveBeenCalled();

    service.publish(pending);
    expect(toUser).toHaveBeenCalledWith(1, SOCKET_EVENTS.NOTIFICATION_NEW, {
      notification: pending[0].notification,
    });
  });

  it('should throw NotFoundException when notification is missing or foreign on markRead', async () => {
    const { service, toUser } = setup([[], []], new Map());

    await expect(service.markRead(1, 555)).rejects.toThrow(NotFoundException);
    expect(toUser).not.toHaveBeenCalled();
  });

  it('should mark selected unread notifications and emit notification:read-batch only when updated', async () => {
    const { service, toUser } = setup(
      [
        [
          { notificationId: 11, readAt: NOW },
          { notificationId: 12, readAt: NOW },
        ],
        [],
      ],
      new Map(),
    );

    const first = await service.markSelectedRead(7, { notificationIds: [11, 12, 99] });
    expect(first).toEqual({
      updatedIds: [11, 12],
      updatedCount: 2,
      readAt: NOW.toISOString(),
    });
    expect(toUser).toHaveBeenCalledTimes(1);
    expect(toUser).toHaveBeenCalledWith(7, SOCKET_EVENTS.NOTIFICATION_READ_BATCH, {
      notificationIds: [11, 12],
      readAt: NOW.toISOString(),
    });

    toUser.mockClear();
    const second = await service.markSelectedRead(7, { notificationIds: [11, 12] });
    expect(second.updatedIds).toEqual([]);
    expect(second.updatedCount).toBe(0);
    expect(toUser).not.toHaveBeenCalled();
  });

  it('should emit notification:read-all only when unread rows matching role were marked', async () => {
    const { service, toUser } = setup([[{ notificationId: 21, readAt: NOW }], []], new Map());

    const marked = await service.markAllRead(7, ROLE.ADMIN);
    expect(marked).toEqual({ updatedCount: 1, readAt: NOW.toISOString() });
    expect(toUser).toHaveBeenCalledWith(7, SOCKET_EVENTS.NOTIFICATION_READ_ALL, marked);

    toUser.mockClear();
    const empty = await service.markAllRead(7, ROLE.ADMIN);
    expect(empty.updatedCount).toBe(0);
    expect(toUser).not.toHaveBeenCalled();
  });
});
