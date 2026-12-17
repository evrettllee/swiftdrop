import { Injectable } from '@nestjs/common';
import type { OrderTransaction } from '@/common/database/order-status-transition';
import { NotificationsService } from '@/modules/notifications/services/notifications.service';
import type {
  CreateNotificationInput,
  PublishedNotification,
} from '@/modules/notifications/types/notifications.types';
import { buildCourierChangeNotifications } from '../utils/order-courier-notifications';
import { buildStatusChangeNotifications } from '../utils/order-notifications-builder';
import {
  buildOrderNotificationLookup,
  loadHistoryByOrderId,
} from '../utils/order-notifications-queries';
import { readOrderTransactionContext } from '../utils/order-transaction-context';

@Injectable()
export class OrderNotificationsService {
  constructor(private readonly notifications: NotificationsService) {}

  async recordFromTransaction(orderTx: OrderTransaction): Promise<PublishedNotification[]> {
    const context = readOrderTransactionContext(orderTx);
    const restartedCourierByOrderId =
      context?.restartedCourierByOrderId ?? new Map<number, number | null>();
    const extraNotifications = context?.extraNotifications ?? [];
    const orderIds = [
      ...new Set([
        ...orderTx.statusChanges.map((change) => change.orderId),
        ...orderTx.courierChanges.map((change) => change.orderId),
      ]),
    ];

    if (orderIds.length === 0 && extraNotifications.length === 0) {
      return [];
    }

    const inputs: CreateNotificationInput[] = [...extraNotifications];

    if (orderIds.length > 0) {
      const historyByOrderId = await loadHistoryByOrderId(orderTx.tx, orderTx);
      const lookup = await buildOrderNotificationLookup(
        orderTx,
        orderIds,
        restartedCourierByOrderId,
        historyByOrderId,
      );

      for (const change of orderTx.statusChanges) {
        const entry = historyByOrderId.get(change.orderId)?.shift();

        if (entry) {
          inputs.push(...buildStatusChangeNotifications({ change, ...entry }, lookup));
        }
      }
      for (const change of orderTx.courierChanges) {
        const entry = historyByOrderId.get(change.orderId)?.shift();

        if (entry) {
          inputs.push(...buildCourierChangeNotifications({ change, ...entry }, lookup));
        }
      }
    }

    return this.notifications.createManyInTx(orderTx.tx, inputs);
  }

  publish(pending: readonly PublishedNotification[]): void {
    this.notifications.publish(pending);
  }
}
