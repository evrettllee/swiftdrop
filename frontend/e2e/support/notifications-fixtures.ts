import { NOTIFICATION_CATEGORY, NOTIFICATION_EVENT_TYPE } from '../../src/shared/config/notifications';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE, type Role } from '../../src/shared/session/auth-user';

export type RawNotification = {
  notificationId: number;
  category: (typeof NOTIFICATION_CATEGORY)[keyof typeof NOTIFICATION_CATEGORY];
  eventType: string;
  title: string;
  body: string;
  payload: Record<string, unknown>;
  isRead: boolean;
  createdAt: string;
  readAt: string | null;
};

export const ROLE_START_ROUTES: Record<Role, string> = {
  [ROLE.CLIENT]: APP_ROUTES.PROFILE,
  [ROLE.COURIER]: APP_ROUTES.COURIER_PROFILE,
  [ROLE.MANAGER]: APP_ROUTES.MANAGER_PROFILE,
  [ROLE.ADMIN]: APP_ROUTES.ADMIN_PROFILE,
};

export const ROLE_NOTIFICATIONS_ROUTES: Record<Role, string> = {
  [ROLE.CLIENT]: APP_ROUTES.NOTIFICATIONS,
  [ROLE.COURIER]: APP_ROUTES.COURIER_NOTIFICATIONS,
  [ROLE.MANAGER]: APP_ROUTES.MANAGER_NOTIFICATIONS,
  [ROLE.ADMIN]: APP_ROUTES.ADMIN_NOTIFICATIONS,
};

export function makeRawNotification(
  notificationId: number,
  overrides: Partial<RawNotification> = {},
): RawNotification {
  return {
    notificationId,
    category: NOTIFICATION_CATEGORY.ORDERS,
    eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
    title: `Событие №${notificationId}`,
    body: `Описание уведомления №${notificationId}`,
    payload: { orderId: 400 + notificationId },
    isRead: false,
    createdAt: new Date(Date.now() - notificationId * 60_000).toISOString(),
    readAt: null,
    ...overrides,
  };
}

export function buildSampleItemsForRole(role: Role): RawNotification[] {
  if (role === ROLE.CLIENT) {
    return [
      makeRawNotification(101, {
        category: NOTIFICATION_CATEGORY.ORDERS,
        eventType: NOTIFICATION_EVENT_TYPE.ORDER_COURIER_ASSIGNED,
        title: 'Курьер назначен на заказ №48213',
        body: 'Дмитрий С. направляется к точке забора',
        payload: { orderId: 48213 },
      }),
      makeRawNotification(102, {
        category: NOTIFICATION_CATEGORY.SUPPORT,
        eventType: NOTIFICATION_EVENT_TYPE.SUPPORT_TICKET_REPLY,
        title: 'Ответ поддержки по обращению №88',
        body: 'Появился новый ответ оператора',
        payload: { ticketId: 88 },
      }),
      makeRawNotification(103, {
        category: NOTIFICATION_CATEGORY.PAYMENTS,
        eventType: NOTIFICATION_EVENT_TYPE.PAYMENT_SUCCEEDED,
        title: 'Оплата прошла',
        body: 'Списано 11,08 BYN',
        payload: { orderId: 48213, paymentId: 19 },
        isRead: true,
        readAt: new Date(Date.now() - 120_000).toISOString(),
      }),
    ];
  }
  if (role === ROLE.COURIER) {
    return [
      makeRawNotification(201, {
        category: NOTIFICATION_CATEGORY.REVIEWS,
        eventType: NOTIFICATION_EVENT_TYPE.REVIEW_RECEIVED,
        title: 'Новый отзыв о доставке',
        body: 'Получена оценка 5 из 5 по заказу №48213',
        payload: { orderId: 48213, reviewId: 12 },
      }),
      makeRawNotification(202, {
        category: NOTIFICATION_CATEGORY.CHAT,
        eventType: NOTIFICATION_EVENT_TYPE.ORDER_CHAT_MESSAGE,
        title: 'Сообщение в чате заказа',
        body: 'Клиент: Подъезд со стороны двора',
        payload: { orderId: 48213, messageId: 33 },
      }),
    ];
  }
  if (role === ROLE.MANAGER) {
    return [
      makeRawNotification(301, {
        category: NOTIFICATION_CATEGORY.OPERATIONS,
        eventType: NOTIFICATION_EVENT_TYPE.ORDER_MANUAL_ASSIGNMENT,
        title: 'Требуется ручное назначение',
        body: 'Заказ №501 ожидает курьера',
        payload: { orderId: 501 },
      }),
      makeRawNotification(302, {
        category: NOTIFICATION_CATEGORY.SUPPORT,
        eventType: NOTIFICATION_EVENT_TYPE.SUPPORT_TICKET_CREATED,
        title: 'Новое обращение в поддержку',
        body: 'Обращение №77 ожидает ответа',
        payload: { ticketId: 77 },
      }),
    ];
  }
  return [
    makeRawNotification(401, {
      category: NOTIFICATION_CATEGORY.SECURITY,
      eventType: NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_CHANGED,
      title: 'Пароль изменён',
      body: 'Все остальные активные сеансы завершены',
      payload: { section: 'security' },
    }),
  ];
}
