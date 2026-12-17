import type { OrderAction, StaffOrderTarget } from '@/features/manager-order-actions';
import type { ManagerOrderListItem } from '@/shared/staff-api';

export type RowAction = (order: ManagerOrderListItem, action: OrderAction) => void;

export function canConfirmRow(order: ManagerOrderListItem): boolean {
  return order.actions.canConfirm;
}

export function canRejectRow(order: ManagerOrderListItem): boolean {
  return order.actions.canReject;
}

export function canAssignRow(order: ManagerOrderListItem): boolean {
  return order.actions.canAssign;
}

export function canCancelRow(order: ManagerOrderListItem): boolean {
  return order.actions.canCancel;
}

export function rowActionTarget(order: ManagerOrderListItem): StaffOrderTarget {
  return {
    orderId: order.id,
    status: order.status,
    courier: order.courier,
    price: order.price,
    paymentState: order.paymentState,
    parcelWeightKg: null,
  };
}
