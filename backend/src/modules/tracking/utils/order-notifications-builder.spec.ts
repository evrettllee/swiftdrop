import { MODERATION_EXPIRATION_REASON } from '@/common/constants/orders.constants';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import {
  buildStatusChangeNotifications,
  type OrderNotificationLookup,
} from './order-notifications-builder';

const LOOKUP: OrderNotificationLookup = {
  clientByOrderId: new Map([[42, 7]]),
  courierUsersByProfileId: new Map(),
  managerUserIds: [11, 12],
  restartedCourierByOrderId: new Map(),
};

describe('buildStatusChangeNotifications moderation events', () => {
  it('should notify all active managers when an order enters awaiting_confirmation', () => {
    const items = buildStatusChangeNotifications(
      {
        change: {
          orderId: 42,
          status: ORDER_STATUS.AWAITING_CONFIRMATION,
          estimatedDeliveryAt: null,
          statusChangedAt: new Date(),
          courierId: null,
        },
        statusHistoryId: 100,
        changedBy: null,
        comment: null,
      },
      LOOKUP,
    );

    expect(items).toHaveLength(2);
    expect(items.map((item) => [item.userId, item.category, item.eventType])).toEqual([
      [11, NOTIFICATION_CATEGORY.OPERATIONS, NOTIFICATION_EVENT_TYPE.ORDER_AWAITING_CONFIRMATION],
      [12, NOTIFICATION_CATEGORY.OPERATIONS, NOTIFICATION_EVENT_TYPE.ORDER_AWAITING_CONFIRMATION],
    ]);
  });

  it('should notify the client on rejection and notify both roles on moderation timeout', () => {
    const rejected = buildStatusChangeNotifications(
      {
        change: {
          orderId: 42,
          status: ORDER_STATUS.REJECTED,
          estimatedDeliveryAt: null,
          statusChangedAt: new Date(),
          courierId: null,
        },
        statusHistoryId: 101,
        changedBy: 11,
        comment: 'Вне зоны',
      },
      LOOKUP,
    );
    expect(rejected).toHaveLength(1);
    expect(rejected[0]).toMatchObject({
      userId: 7,
      eventType: NOTIFICATION_EVENT_TYPE.ORDER_REJECTED,
    });

    const expired = buildStatusChangeNotifications(
      {
        change: {
          orderId: 42,
          status: ORDER_STATUS.CANCELLED,
          estimatedDeliveryAt: null,
          statusChangedAt: new Date(),
          courierId: null,
        },
        statusHistoryId: 102,
        changedBy: null,
        comment: MODERATION_EXPIRATION_REASON,
      },
      LOOKUP,
    );
    expect(expired.map((item) => [item.userId, item.category, item.eventType])).toEqual([
      [7, NOTIFICATION_CATEGORY.ORDERS, NOTIFICATION_EVENT_TYPE.ORDER_CANCELLED],
      [11, NOTIFICATION_CATEGORY.OPERATIONS, NOTIFICATION_EVENT_TYPE.ORDER_CANCELLED],
      [12, NOTIFICATION_CATEGORY.OPERATIONS, NOTIFICATION_EVENT_TYPE.ORDER_CANCELLED],
    ]);
  });
});
