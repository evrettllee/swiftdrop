import type { NotificationItem } from '@/shared/api';
import { NOTIFICATION_CATEGORY, NOTIFICATION_EVENT_TYPE } from '@/shared/config';
import {
  APP_ROUTES,
  CHAT_SEARCH_PARAM,
  CHAT_SEARCH_PARAM_OPEN,
  getManagerOrderPath,
  getManagerTicketPath,
  getOrderPath,
  getSupportTicketPath,
} from '@/shared/routes';
import { ROLE, type Role } from '@/shared/session';

function appendChatOpen(path: string): string {
  return `${path}?${CHAT_SEARCH_PARAM}=${CHAT_SEARCH_PARAM_OPEN}`;
}

function isPositiveInt(value: number | undefined): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function isOrderChatNotification(notification: NotificationItem): boolean {
  return (
    notification.category === NOTIFICATION_CATEGORY.CHAT ||
    notification.eventType === NOTIFICATION_EVENT_TYPE.ORDER_CHAT_MESSAGE ||
    notification.eventType === NOTIFICATION_EVENT_TYPE.LEGACY_CHAT
  );
}

function resolveClientDestination(notification: NotificationItem): string | null {
  const { category, payload } = notification;
  if (isOrderChatNotification(notification)) {
    return isPositiveInt(payload.orderId) ? appendChatOpen(getOrderPath(payload.orderId)) : null;
  }
  if (category === NOTIFICATION_CATEGORY.ORDERS || category === NOTIFICATION_CATEGORY.PAYMENTS) {
    return isPositiveInt(payload.orderId) ? getOrderPath(payload.orderId) : null;
  }
  if (category === NOTIFICATION_CATEGORY.SUPPORT) {
    return isPositiveInt(payload.ticketId)
      ? getSupportTicketPath(APP_ROUTES.SUPPORT, payload.ticketId)
      : APP_ROUTES.SUPPORT;
  }
  if (category === NOTIFICATION_CATEGORY.SECURITY) {
    return APP_ROUTES.PROFILE;
  }
  return null;
}

function resolveCourierDestination(notification: NotificationItem): string | null {
  const { category, payload } = notification;
  if (isOrderChatNotification(notification)) {
    return appendChatOpen(APP_ROUTES.COURIER_WORK);
  }
  if (category === NOTIFICATION_CATEGORY.ORDERS) {
    return APP_ROUTES.COURIER_WORK;
  }
  if (category === NOTIFICATION_CATEGORY.SUPPORT) {
    return isPositiveInt(payload.ticketId)
      ? getSupportTicketPath(APP_ROUTES.COURIER_SUPPORT, payload.ticketId)
      : APP_ROUTES.COURIER_SUPPORT;
  }
  if (category === NOTIFICATION_CATEGORY.REVIEWS) {
    return APP_ROUTES.COURIER_REVIEWS;
  }
  if (category === NOTIFICATION_CATEGORY.SECURITY) {
    return APP_ROUTES.COURIER_PROFILE;
  }
  return null;
}

function resolveManagerDestination(notification: NotificationItem): string | null {
  const { category, payload } = notification;
  if (category === NOTIFICATION_CATEGORY.ORDERS || category === NOTIFICATION_CATEGORY.OPERATIONS) {
    return isPositiveInt(payload.orderId)
      ? getManagerOrderPath(payload.orderId)
      : APP_ROUTES.MANAGER_ORDERS;
  }
  if (category === NOTIFICATION_CATEGORY.SUPPORT) {
    return isPositiveInt(payload.ticketId)
      ? getManagerTicketPath(payload.ticketId)
      : APP_ROUTES.MANAGER_SUPPORT;
  }
  if (category === NOTIFICATION_CATEGORY.SECURITY) {
    return APP_ROUTES.MANAGER_PROFILE;
  }
  return null;
}

function resolveAdminDestination(notification: NotificationItem): string | null {
  if (notification.category === NOTIFICATION_CATEGORY.SECURITY) {
    return APP_ROUTES.ADMIN_PROFILE;
  }
  return null;
}

const ROLE_DESTINATION_RESOLVERS: Record<Role, (notification: NotificationItem) => string | null> =
  {
    [ROLE.CLIENT]: resolveClientDestination,
    [ROLE.COURIER]: resolveCourierDestination,
    [ROLE.MANAGER]: resolveManagerDestination,
    [ROLE.ADMIN]: resolveAdminDestination,
  };

export function resolveNotificationDestination(
  notification: NotificationItem,
  role: Role,
): string | null {
  return ROLE_DESTINATION_RESOLVERS[role](notification);
}
