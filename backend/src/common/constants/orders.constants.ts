import { MS_PER_MINUTE } from '@/common/constants/time.constants';
import { ORDER_STATUS, type OrderStatus } from '@/common/enums/order-status.enum';

export const PAYMENT_DEADLINE_MINUTES = 30;
export const PAYMENT_DEADLINE_MS = PAYMENT_DEADLINE_MINUTES * MS_PER_MINUTE;
export const MODERATION_DEADLINE_MINUTES = 5;
export const MODERATION_DEADLINE_MS = MODERATION_DEADLINE_MINUTES * MS_PER_MINUTE;
export const AUTO_SEARCH_TIMEOUT_MINUTES = 10;
export const AUTO_SEARCH_TIMEOUT_MS = AUTO_SEARCH_TIMEOUT_MINUTES * MS_PER_MINUTE;
export const MANUAL_ASSIGNMENT_DEADLINE_MINUTES = 20;
export const MANUAL_ASSIGNMENT_DEADLINE_MS = MANUAL_ASSIGNMENT_DEADLINE_MINUTES * MS_PER_MINUTE;
export const MODERATION_EXPIRATION_REASON =
  'Заказ не был подтверждён менеджером за отведённое время.';
export const PAID_ORDER_EXPIRATION_REASON =
  'Не удалось найти свободного курьера за отведённое время.';
export const EXTERNAL_REFUND_CANCELLATION_REASON = 'Оплата по заказу возвращена.';

export const CANCELLABLE_STATUSES: readonly OrderStatus[] = [
  ORDER_STATUS.PENDING,
  ORDER_STATUS.AWAITING_CONFIRMATION,
  ORDER_STATUS.CONFIRMED,
  ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT,
  ORDER_STATUS.COURIER_ASSIGNED,
];

// Both orders and payments find an order by its id, so they answer with the same texts.
export const ORDER_ID_INVALID_MESSAGE = 'Некорректный номер заказа';
export const ORDER_NOT_FOUND_MESSAGE = 'Заказ не найден';
// Assignment and deliveries: the order row is held by another operation (a cancellation, an accept).
export const ORDER_BUSY_MESSAGE = 'Заказ сейчас обновляется. Попробуйте ещё раз';

// The statuses in which an order is with its courier: a courier has at most one such order.
export const COURIER_ACTIVE_ORDER_STATUSES = [
  ORDER_STATUS.COURIER_ASSIGNED,
  ORDER_STATUS.PICKED_UP,
  ORDER_STATUS.IN_TRANSIT,
] as const;

export const ORDER_FINISHED_STATUSES = [
  ORDER_STATUS.DELIVERED,
  ORDER_STATUS.CANCELLED,
  ORDER_STATUS.REJECTED,
] as const;

export const COURIER_HISTORY_STATUSES = [ORDER_STATUS.DELIVERED, ORDER_STATUS.CANCELLED] as const;

// The chat of an order takes new messages only while the order is with its courier; before and
// after that its history is still readable.
export const CHAT_WRITABLE_STATUSES = COURIER_ACTIVE_ORDER_STATUSES;

export const STAFF_MODERATION_STATUSES = [ORDER_STATUS.AWAITING_CONFIRMATION] as const;

export const STAFF_ASSIGNABLE_STATUSES = [
  ORDER_STATUS.CONFIRMED,
  ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT,
] as const;

export const STAFF_REASSIGNABLE_STATUSES = [ORDER_STATUS.COURIER_ASSIGNED] as const;

export const STAFF_AUTO_ASSIGN_RESTARTABLE_STATUSES = [
  ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT,
  ORDER_STATUS.COURIER_ASSIGNED,
] as const;

export const STAFF_CANCELLABLE_STATUSES = [
  ORDER_STATUS.PENDING,
  ORDER_STATUS.CONFIRMED,
  ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT,
  ORDER_STATUS.COURIER_ASSIGNED,
] as const;
