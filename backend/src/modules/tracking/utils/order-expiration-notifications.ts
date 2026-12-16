import {
  MODERATION_EXPIRATION_REASON,
  PAID_ORDER_EXPIRATION_REASON,
} from '@/common/constants/orders.constants';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { ORDER_EXPIRED_NOTIFICATION_TEXTS } from '@/modules/notifications/constants/notification-texts.constants';
import type { CreateNotificationInput } from '@/modules/notifications/types/notifications.types';
import type {
  OrderNotificationLookup,
  OrderStatusChangeEntry,
} from './order-notifications-builder';

export function isPaidSearchExpiration(entry: OrderStatusChangeEntry): boolean {
  return (
    entry.change.status === ORDER_STATUS.CANCELLED &&
    entry.changedBy === null &&
    (entry.comment === PAID_ORDER_EXPIRATION_REASON ||
      entry.comment === MODERATION_EXPIRATION_REASON)
  );
}

export function buildSearchExpirationNotifications(
  entry: OrderStatusChangeEntry,
  clientId: number,
  lookup: OrderNotificationLookup,
): CreateNotificationInput[] {
  const { change, statusHistoryId, comment } = entry;
  const isModeration = comment === MODERATION_EXPIRATION_REASON;
  const clientText = isModeration
    ? ORDER_EXPIRED_NOTIFICATION_TEXTS.MODERATION_CLIENT
    : ORDER_EXPIRED_NOTIFICATION_TEXTS.CLIENT;
  const managerText = isModeration
    ? ORDER_EXPIRED_NOTIFICATION_TEXTS.MODERATION_MANAGER
    : ORDER_EXPIRED_NOTIFICATION_TEXTS.MANAGER;
  const results: CreateNotificationInput[] = [
    {
      userId: clientId,
      category: NOTIFICATION_CATEGORY.ORDERS,
      eventType: NOTIFICATION_EVENT_TYPE.ORDER_CANCELLED,
      title: clientText.title,
      body: clientText.body(change.orderId),
      payload: { orderId: change.orderId },
      eventKey: `${NOTIFICATION_EVENT_TYPE.ORDER_CANCELLED}:${change.orderId}:h${statusHistoryId}:u${clientId}`,
    },
  ];

  for (const managerId of lookup.managerUserIds) {
    results.push({
      userId: managerId,
      category: NOTIFICATION_CATEGORY.OPERATIONS,
      eventType: NOTIFICATION_EVENT_TYPE.ORDER_CANCELLED,
      title: managerText.title,
      body: managerText.body(change.orderId),
      payload: { orderId: change.orderId },
      eventKey: `${NOTIFICATION_EVENT_TYPE.ORDER_CANCELLED}:${change.orderId}:h${statusHistoryId}:u${managerId}`,
    });
  }

  return results;
}
