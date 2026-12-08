import { expect, test } from '@playwright/test';
import type { NotificationItem } from '@/shared/api';
import { NOTIFICATION_CATEGORY, NOTIFICATION_EVENT_TYPE } from '@/shared/config';
import { APP_ROUTES } from '@/shared/routes';
import { ROLE } from '@/shared/session';
import { resolveNotificationDestination } from './notification-destination';

function makeNotification(overrides: Partial<NotificationItem>): NotificationItem {
  return {
    notificationId: 1,
    category: NOTIFICATION_CATEGORY.ORDERS,
    eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
    title: 'Заголовок',
    body: 'Текст',
    payload: {},
    isRead: false,
    createdAt: new Date('2026-12-03T12:00:00.000Z'),
    readAt: null,
    ...overrides,
  };
}

test('should resolve client order, chat, payment, support and security destinations', () => {
  expect(
    resolveNotificationDestination(makeNotification({ payload: { orderId: 15 } }), ROLE.CLIENT),
  ).toBe('/orders/15');
  expect(
    resolveNotificationDestination(
      makeNotification({
        category: NOTIFICATION_CATEGORY.CHAT,
        eventType: NOTIFICATION_EVENT_TYPE.ORDER_CHAT_MESSAGE,
        payload: { orderId: 15, messageId: 9 },
      }),
      ROLE.CLIENT,
    ),
  ).toBe('/orders/15?chat=1');
  expect(
    resolveNotificationDestination(
      makeNotification({
        category: NOTIFICATION_CATEGORY.SUPPORT,
        eventType: NOTIFICATION_EVENT_TYPE.SUPPORT_TICKET_REPLY,
        payload: { ticketId: 88 },
      }),
      ROLE.CLIENT,
    ),
  ).toBe('/support/88');
  expect(
    resolveNotificationDestination(
      makeNotification({
        category: NOTIFICATION_CATEGORY.SECURITY,
        eventType: NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_CHANGED,
        payload: {},
      }),
      ROLE.CLIENT,
    ),
  ).toBe(APP_ROUTES.PROFILE);
});

test('should keep courier inside courier routes and resolve review, support and chat destinations', () => {
  expect(
    resolveNotificationDestination(makeNotification({ payload: { orderId: 15 } }), ROLE.COURIER),
  ).toBe(APP_ROUTES.COURIER_WORK);
  expect(
    resolveNotificationDestination(
      makeNotification({
        category: NOTIFICATION_CATEGORY.CHAT,
        eventType: NOTIFICATION_EVENT_TYPE.ORDER_CHAT_MESSAGE,
        payload: { orderId: 15 },
      }),
      ROLE.COURIER,
    ),
  ).toBe('/courier?chat=1');
  expect(
    resolveNotificationDestination(
      makeNotification({
        category: NOTIFICATION_CATEGORY.REVIEWS,
        eventType: NOTIFICATION_EVENT_TYPE.REVIEW_RECEIVED,
        payload: { orderId: 15, reviewId: 4 },
      }),
      ROLE.COURIER,
    ),
  ).toBe(APP_ROUTES.COURIER_REVIEWS);
  expect(
    resolveNotificationDestination(
      makeNotification({
        category: NOTIFICATION_CATEGORY.SUPPORT,
        payload: { ticketId: 21 },
      }),
      ROLE.COURIER,
    ),
  ).toBe('/courier/support/21');
});

test('should resolve manager and admin routes and return null when payload lacks required ids', () => {
  expect(
    resolveNotificationDestination(
      makeNotification({
        category: NOTIFICATION_CATEGORY.OPERATIONS,
        eventType: NOTIFICATION_EVENT_TYPE.ORDER_MANUAL_ASSIGNMENT,
        payload: { orderId: 501 },
      }),
      ROLE.MANAGER,
    ),
  ).toBe('/manager/orders/501');
  expect(
    resolveNotificationDestination(
      makeNotification({
        category: NOTIFICATION_CATEGORY.SUPPORT,
        payload: { ticketId: 77 },
      }),
      ROLE.MANAGER,
    ),
  ).toBe('/manager/support?ticket=77');
  expect(
    resolveNotificationDestination(
      makeNotification({
        category: NOTIFICATION_CATEGORY.SECURITY,
        payload: {},
      }),
      ROLE.ADMIN,
    ),
  ).toBe(APP_ROUTES.ADMIN_PROFILE);
  expect(resolveNotificationDestination(makeNotification({ payload: {} }), ROLE.CLIENT)).toBeNull();
  expect(
    resolveNotificationDestination(
      makeNotification({ category: NOTIFICATION_CATEGORY.ORDERS, payload: { orderId: 5 } }),
      ROLE.ADMIN,
    ),
  ).toBeNull();
});
