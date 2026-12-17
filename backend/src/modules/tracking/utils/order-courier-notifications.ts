import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import type { CreateNotificationInput } from '@/modules/notifications/types/notifications.types';
import {
  buildSearchExpirationNotifications,
  isPaidSearchExpiration,
} from './order-expiration-notifications';
import type {
  OrderCourierChangeEntry,
  OrderNotificationLookup,
  OrderStatusChangeEntry,
} from './order-notifications-builder';
import { buildOrderTemplateNotification } from './order-notifications-builder';

export function buildConfirmedNotifications(
  entry: OrderStatusChangeEntry,
  clientId: number,
  lookup: OrderNotificationLookup,
): CreateNotificationInput[] {
  const {
    change: { orderId },
    statusHistoryId,
    changedBy,
  } = entry;

  if (!lookup.restartedCourierByOrderId.has(orderId)) {
    return [
      buildOrderTemplateNotification(
        clientId,
        orderId,
        NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
        `order_confirmed:${orderId}`,
      ),
    ];
  }

  const prevProfileId = lookup.restartedCourierByOrderId.get(orderId) ?? null;
  const prevUserId =
    prevProfileId !== null ? lookup.courierUsersByProfileId.get(prevProfileId) : undefined;

  return prevUserId !== undefined && prevUserId !== changedBy
    ? [
        buildOrderTemplateNotification(
          prevUserId,
          orderId,
          NOTIFICATION_EVENT_TYPE.ORDER_UNASSIGNED,
          `order_unassigned:${orderId}:h${statusHistoryId}:u${prevUserId}`,
        ),
      ]
    : [];
}

export function buildAssignedOrCancelledNotifications(
  entry: OrderStatusChangeEntry,
  clientId: number,
  lookup: OrderNotificationLookup,
): CreateNotificationInput[] {
  if (isPaidSearchExpiration(entry)) {
    return buildSearchExpirationNotifications(entry, clientId, lookup);
  }

  const { change, statusHistoryId, changedBy } = entry;
  const isCancel = change.status === ORDER_STATUS.CANCELLED;
  const results: CreateNotificationInput[] = [];

  if (clientId !== changedBy) {
    const clientEvent = isCancel
      ? NOTIFICATION_EVENT_TYPE.ORDER_CANCELLED
      : NOTIFICATION_EVENT_TYPE.ORDER_COURIER_ASSIGNED;
    results.push(
      buildOrderTemplateNotification(
        clientId,
        change.orderId,
        clientEvent,
        `${clientEvent}:${change.orderId}:h${statusHistoryId}:u${clientId}`,
      ),
    );
  }

  const courierUserId =
    change.courierId !== null ? lookup.courierUsersByProfileId.get(change.courierId) : undefined;

  if (courierUserId !== undefined && courierUserId !== changedBy) {
    const courierEvent = isCancel
      ? NOTIFICATION_EVENT_TYPE.ORDER_CANCELLED
      : NOTIFICATION_EVENT_TYPE.ORDER_ASSIGNED;
    results.push(
      buildOrderTemplateNotification(
        courierUserId,
        change.orderId,
        courierEvent,
        `${courierEvent}:${change.orderId}:h${statusHistoryId}:u${courierUserId}`,
      ),
    );
  }

  return results;
}

export function buildCourierChangeNotifications(
  entry: OrderCourierChangeEntry,
  lookup: OrderNotificationLookup,
): CreateNotificationInput[] {
  const { change, statusHistoryId, changedBy } = entry;
  const clientId = lookup.clientByOrderId.get(change.orderId);
  const results: CreateNotificationInput[] = [];
  const prevUserId =
    change.previousCourierId !== null
      ? lookup.courierUsersByProfileId.get(change.previousCourierId)
      : undefined;
  const newUserId =
    change.courierId !== null ? lookup.courierUsersByProfileId.get(change.courierId) : undefined;

  if (prevUserId !== undefined && prevUserId !== changedBy) {
    results.push(
      buildOrderTemplateNotification(
        prevUserId,
        change.orderId,
        NOTIFICATION_EVENT_TYPE.ORDER_UNASSIGNED,
        `order_unassigned:${change.orderId}:h${statusHistoryId}:u${prevUserId}`,
      ),
    );
  }
  if (newUserId !== undefined && newUserId !== changedBy) {
    results.push(
      buildOrderTemplateNotification(
        newUserId,
        change.orderId,
        NOTIFICATION_EVENT_TYPE.ORDER_ASSIGNED,
        `order_assigned:${change.orderId}:h${statusHistoryId}:u${newUserId}`,
      ),
    );
  }
  if (clientId !== undefined && clientId !== changedBy) {
    results.push(
      buildOrderTemplateNotification(
        clientId,
        change.orderId,
        NOTIFICATION_EVENT_TYPE.ORDER_COURIER_ASSIGNED,
        `order_courier_assigned:${change.orderId}:h${statusHistoryId}`,
      ),
    );
  }

  return results;
}
