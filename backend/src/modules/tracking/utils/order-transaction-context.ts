import type { OrderTransaction } from '@/common/database/order-status-transition';
import type { CreateNotificationInput } from '@/modules/notifications/types/notifications.types';

export type OrderTransactionNotificationContext = {
  readonly extraNotifications: CreateNotificationInput[];
  readonly restartedCourierByOrderId: Map<number, number | null>;
};

const orderTransactionContexts = new WeakMap<
  OrderTransaction,
  OrderTransactionNotificationContext
>();

export function attachOrderTransactionContext(orderTx: OrderTransaction): void {
  orderTransactionContexts.set(orderTx, {
    extraNotifications: [],
    restartedCourierByOrderId: new Map<number, number | null>(),
  });
}

export function addOrderTransactionNotifications(
  orderTx: OrderTransaction,
  inputs: readonly CreateNotificationInput[],
): void {
  const context = orderTransactionContexts.get(orderTx);

  if (context) {
    context.extraNotifications.push(...inputs);
  }
}

export function markOrderSearchRestarted(
  orderTx: OrderTransaction,
  orderId: number,
  previousCourierId: number | null,
): void {
  const context = orderTransactionContexts.get(orderTx);

  if (context) {
    context.restartedCourierByOrderId.set(orderId, previousCourierId);
  }
}

export function readOrderTransactionContext(
  orderTx: OrderTransaction,
): OrderTransactionNotificationContext | undefined {
  return orderTransactionContexts.get(orderTx);
}
