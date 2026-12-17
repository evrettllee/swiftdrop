import { ORDER_STATUS, type OrderStatus } from '@/shared/api';
import { UI_TEXTS } from '@/shared/config';

export const ORDER_HEADER_TEXTS = {
  BREADCRUMBS_LABEL: 'Хлебные крошки',
  ORDERS: UI_TEXTS.ORDERS,
  BACK_TO_ORDERS: 'Все заказы',
  title: (orderNumber: string) => `Заказ ${orderNumber}`,
  createdAt: (date: string) => `Оформлен ${date}`,
} as const;

export const ORDER_TEXTS = {
  ORDER_NUMBER_PREFIX: '№',
  // The parts of an address are joined by it: "Свердлова, 13а".
  ADDRESS_PARTS_SEPARATOR: ', ',
  apartment: (apartment: string) => `кв. ${apartment}`,
  weight: (weight: string) => `${weight} кг`,
  size: (length: number, width: number, height: number) => `${length} × ${width} × ${height} см`,
} as const;

// The facts of a parcel on the pages of an order.
export const PARCEL_FACT_TEXTS = {
  WEIGHT: 'Вес',
  SIZE: 'Размеры',
  FRAGILE: 'Хрупкое',
  YES: 'Да',
  NO: 'Нет',
} as const;

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  [ORDER_STATUS.PENDING]: 'Ожидает оплаты',
  [ORDER_STATUS.AWAITING_CONFIRMATION]: 'Ожидает подтверждения',
  [ORDER_STATUS.CONFIRMED]: 'Подтверждён',
  [ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT]: 'Подбираем курьера',
  [ORDER_STATUS.COURIER_ASSIGNED]: 'Курьер назначен',
  [ORDER_STATUS.PICKED_UP]: 'Курьер забрал',
  [ORDER_STATUS.IN_TRANSIT]: 'В пути',
  [ORDER_STATUS.DELIVERED]: 'Доставлен',
  [ORDER_STATUS.CANCELLED]: 'Отменён',
  [ORDER_STATUS.REJECTED]: 'Отклонён',
};

export const STAFF_ORDER_STATUS_LABELS: Partial<Record<OrderStatus, string>> = {
  [ORDER_STATUS.PENDING]: 'Ждёт оплаты',
  [ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT]: 'Ждёт назначения',
};
