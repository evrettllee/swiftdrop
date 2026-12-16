import type {
  OrderCourierChanged,
  OrderStatusChange,
} from '@/common/database/order-status-transition';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { NOTIFICATION_EVENT_TEMPLATES } from '@/modules/notifications/constants/notification-texts.constants';
import type { CreateNotificationInput } from '@/modules/notifications/types/notifications.types';
import {
  buildAssignedOrCancelledNotifications,
  buildConfirmedNotifications,
} from './order-courier-notifications';

export type OrderNotificationLookup = {
  readonly clientByOrderId: ReadonlyMap<number, number>;
  readonly courierUsersByProfileId: ReadonlyMap<number, number>;
  readonly managerUserIds: readonly number[];
  readonly restartedCourierByOrderId: ReadonlyMap<number, number | null>;
};

export type OrderStatusChangeEntry = {
  readonly change: OrderStatusChange;
  readonly statusHistoryId: number;
  readonly changedBy: number | null;
  readonly comment: string | null;
};

export type OrderCourierChangeEntry = {
  readonly change: OrderCourierChanged;
  readonly statusHistoryId: number;
  readonly changedBy: number | null;
  readonly comment: string | null;
};

type OrderTemplateEvent =
  | typeof NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED
  | typeof NOTIFICATION_EVENT_TYPE.ORDER_REJECTED
  | typeof NOTIFICATION_EVENT_TYPE.ORDER_COURIER_ASSIGNED
  | typeof NOTIFICATION_EVENT_TYPE.ORDER_ASSIGNED
  | typeof NOTIFICATION_EVENT_TYPE.ORDER_UNASSIGNED
  | typeof NOTIFICATION_EVENT_TYPE.ORDER_PICKED_UP
  | typeof NOTIFICATION_EVENT_TYPE.ORDER_IN_TRANSIT
  | typeof NOTIFICATION_EVENT_TYPE.ORDER_DELIVERED
  | typeof NOTIFICATION_EVENT_TYPE.ORDER_CANCELLED;

type ManagerOperationsEvent =
  | typeof NOTIFICATION_EVENT_TYPE.ORDER_AWAITING_CONFIRMATION
  | typeof NOTIFICATION_EVENT_TYPE.ORDER_MANUAL_ASSIGNMENT;

const CLIENT_STAGE_EVENTS: ReadonlyMap<string, OrderTemplateEvent> = new Map([
  [ORDER_STATUS.PICKED_UP, NOTIFICATION_EVENT_TYPE.ORDER_PICKED_UP],
  [ORDER_STATUS.IN_TRANSIT, NOTIFICATION_EVENT_TYPE.ORDER_IN_TRANSIT],
  [ORDER_STATUS.DELIVERED, NOTIFICATION_EVENT_TYPE.ORDER_DELIVERED],
]);

export function buildOrderTemplateNotification(
  userId: number,
  orderId: number,
  eventType: OrderTemplateEvent,
  key: string,
): CreateNotificationInput {
  const template = NOTIFICATION_EVENT_TEMPLATES[eventType];

  return {
    userId,
    category: NOTIFICATION_CATEGORY.ORDERS,
    eventType,
    title: template.title,
    body: template.body(orderId),
    payload: { orderId },
    eventKey: key,
  };
}

const MANAGER_OPERATIONS_EVENTS: ReadonlyMap<string, ManagerOperationsEvent> = new Map([
  [ORDER_STATUS.AWAITING_CONFIRMATION, NOTIFICATION_EVENT_TYPE.ORDER_AWAITING_CONFIRMATION],
  [ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT, NOTIFICATION_EVENT_TYPE.ORDER_MANUAL_ASSIGNMENT],
]);

function buildManagerOperationsNotifications(
  orderId: number,
  statusHistoryId: number,
  eventType: ManagerOperationsEvent,
  managerUserIds: readonly number[],
): CreateNotificationInput[] {
  const template = NOTIFICATION_EVENT_TEMPLATES[eventType];

  return managerUserIds.map((managerId) => ({
    userId: managerId,
    category: NOTIFICATION_CATEGORY.OPERATIONS,
    eventType,
    title: template.title,
    body: template.body(orderId),
    payload: { orderId },
    eventKey: `${eventType}:${orderId}:h${statusHistoryId}:u${managerId}`,
  }));
}

export function buildStatusChangeNotifications(
  entry: OrderStatusChangeEntry,
  lookup: OrderNotificationLookup,
): CreateNotificationInput[] {
  const { change, statusHistoryId, changedBy } = entry;
  const clientId = lookup.clientByOrderId.get(change.orderId);

  if (clientId === undefined) return [];
  const managerEvent = MANAGER_OPERATIONS_EVENTS.get(change.status);
  if (managerEvent) {
    return buildManagerOperationsNotifications(
      change.orderId,
      statusHistoryId,
      managerEvent,
      lookup.managerUserIds,
    );
  }
  if (change.status === ORDER_STATUS.CONFIRMED) {
    return buildConfirmedNotifications(entry, clientId, lookup);
  }
  if (change.status === ORDER_STATUS.REJECTED) {
    return clientId === changedBy
      ? []
      : [
          buildOrderTemplateNotification(
            clientId,
            change.orderId,
            NOTIFICATION_EVENT_TYPE.ORDER_REJECTED,
            `${NOTIFICATION_EVENT_TYPE.ORDER_REJECTED}:${change.orderId}:h${statusHistoryId}:u${clientId}`,
          ),
        ];
  }
  if (change.status === ORDER_STATUS.COURIER_ASSIGNED || change.status === ORDER_STATUS.CANCELLED) {
    return buildAssignedOrCancelledNotifications(entry, clientId, lookup);
  }

  const stageEvent = CLIENT_STAGE_EVENTS.get(change.status);

  return stageEvent && clientId !== changedBy
    ? [
        buildOrderTemplateNotification(
          clientId,
          change.orderId,
          stageEvent,
          `${stageEvent}:${change.orderId}:h${statusHistoryId}`,
        ),
      ]
    : [];
}
