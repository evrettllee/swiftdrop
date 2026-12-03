import { expect, test } from '@playwright/test';
import { notificationItemSchema } from '@/shared/api';
import {
  markAllNotificationsReadSchema,
  notificationsPageSchema,
  unreadNotificationsCountSchema,
} from './notification-api';

test('should validate notification item and cursor page schemas', () => {
  const page = notificationsPageSchema.parse({
    items: [
      {
        notificationId: 12,
        category: 'orders',
        eventType: 'order_confirmed',
        title: 'Заказ №42 подтверждён',
        body: 'Ищем курьера',
        payload: { orderId: 42 },
        isRead: false,
        createdAt: '2026-12-03T14:00:00.000Z',
        readAt: null,
      },
    ],
    nextCursor: 'cursor-2',
    total: 10,
  });

  expect(page.items).toHaveLength(1);
  expect(page.items[0].createdAt).toBeInstanceOf(Date);
  expect(page.items[0].payload.orderId).toBe(42);
  expect(page.nextCursor).toBe('cursor-2');
});

test('should validate unread count and mark-all-read schemas', () => {
  expect(unreadNotificationsCountSchema.parse({ unreadCount: 5 })).toEqual({ unreadCount: 5 });
  const markAll = markAllNotificationsReadSchema.parse({
    updatedCount: 3,
    readAt: '2026-12-03T15:00:00.000Z',
  });
  expect(markAll.updatedCount).toBe(3);
  expect(markAll.readAt).toBeInstanceOf(Date);
});

test('should reject invalid notification payloads', () => {
  expect(() =>
    notificationItemSchema.parse({
      notificationId: 0,
      category: 'unknown',
      eventType: 'x',
      title: 'T',
      body: 'B',
      payload: {},
      isRead: false,
      createdAt: '2026-12-03T14:00:00.000Z',
      readAt: null,
    }),
  ).toThrow();
});
