import { ORDER_STATUS, type OrderStatus } from '../../../src/shared/api/endpoints/order';
import {
  BASE_PAYMENT,
  COURIER_ID,
  entry,
  INITIAL_HISTORY,
  INITIAL_OFFERS,
  minutesAgo,
  minutesAhead,
  NO_ACTIONS,
  POINT,
} from './manager-order-base';

export { COURIER_ID, minutesAhead };
export const MANAGER_ORDER_ID = 48231;
export const COURIER_POINT = { latitude: 53.905, longitude: 27.54 };
const CLIENT_PHONE: string | null = '+375259041162';

const TICKETS = [
  {
    id: 91,
    topic: 'order_problem',
    subject: 'Курьер не может найти подъезд',
    status: 'open',
    awaitingStaff: true,
    lastMessageAt: minutesAgo(4),
    author: 'client',
  },
];

export function awaitingOrder() {
  return {
    id: MANAGER_ORDER_ID,
    status: ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT as OrderStatus,
    createdAt: minutesAgo(41),
    paidAt: minutesAgo(40) as string | null,
    confirmedAt: minutesAgo(40) as string | null,
    statusChangedAt: minutesAgo(35),
    finishedAt: null as string | null,
    estimatedDeliveryAt: null as string | null,
    client: { id: 7, name: 'Виктор Шуляк', phone: CLIENT_PHONE, email: 'v.shulyak@mail.by' },
    courier: null as object | null,
    recipient: { name: 'Светлана Шуляк', phone: '+375294056318' },
    route: {
      from: { ...POINT, street: 'ул. Богдановича', latitude: 53.9201, longitude: 27.5753 },
      to: { ...POINT, street: 'ул. Кирова', latitude: 53.8962, longitude: 27.5519 },
    },
    parcel: { weight: 2.5, length: 35, width: 25, height: 15, fragile: false },
    pricing: {
      price: 12.3,
      coefficient: 1,
      distanceKm: 9.41,
      estimatedMinutes: 27,
      tariffName: 'Минск, стандарт',
    },
    payment: {
      ...BASE_PAYMENT,
      state: 'paid',
      paidAt: minutesAgo(40) as string | null,
      refundedAt: null as string | null,
    },
    history: INITIAL_HISTORY,
    offers: INITIAL_OFFERS,
    tickets: [] as object[],
    review: null as object | null,
    actions: { ...NO_ACTIONS, canAssign: true, canRestartAutoAssign: true, canCancel: true },
    serverNow: minutesAgo(0),
    confirmationExpiresAt: null as string | null,
    autoSearchEndsAt: null as string | null,
    assignmentExpiresAt: null as string | null,
    actionsExpireAt: null as string | null,
    rejectionReason: null as string | null,
  };
}

export function moderationOrder(): RawManagerOrder {
  const order = awaitingOrder();
  return {
    ...order,
    status: ORDER_STATUS.AWAITING_CONFIRMATION,
    confirmedAt: null,
    statusChangedAt: minutesAgo(1),
    history: [
      entry(ORDER_STATUS.PENDING, 2, 'client'),
      entry(ORDER_STATUS.AWAITING_CONFIRMATION, 1),
    ],
    offers: [],
    actions: { ...NO_ACTIONS, canConfirm: true, canReject: true },
    confirmationExpiresAt: minutesAhead(4),
    actionsExpireAt: minutesAhead(4),
  };
}

export type RawManagerOrder = ReturnType<typeof awaitingOrder>;

export function assignedOrder(): RawManagerOrder {
  const order = awaitingOrder();
  return {
    ...order,
    status: ORDER_STATUS.COURIER_ASSIGNED,
    statusChangedAt: minutesAgo(3),
    estimatedDeliveryAt: minutesAhead(40),
    courier: {
      id: COURIER_ID,
      name: 'Андрей Король',
      phone: '+375293771290',
      vehicle: { type: 'car', brand: 'Renault', model: 'Logan', plate: '4521 KE-7' },
      ratingAverage: null as number | null,
      ratingCount: 0,
    },
    history: [
      ...order.history,
      { ...entry(ORDER_STATUS.COURIER_ASSIGNED, 3, 'staff'), actorName: 'Ольга М.' },
    ],
    tickets: TICKETS,
    actions: { ...NO_ACTIONS, canReassign: true, canRestartAutoAssign: true, canCancel: true },
  };
}

export function deliveredOrder(): RawManagerOrder {
  const order = assignedOrder();
  return {
    ...order,
    status: ORDER_STATUS.DELIVERED,
    finishedAt: minutesAgo(1),
    statusChangedAt: minutesAgo(1),
    history: [...order.history, entry(ORDER_STATUS.DELIVERED, 1, 'courier')],
    tickets: [],
    actions: NO_ACTIONS,
  };
}

export function cancelledOrder(): RawManagerOrder {
  const order = awaitingOrder();
  return {
    ...order,
    status: ORDER_STATUS.CANCELLED,
    statusChangedAt: minutesAgo(2),
    payment: {
      ...BASE_PAYMENT,
      state: 'refunded',
      paidAt: minutesAgo(40),
      refundedAt: minutesAgo(2),
      refundStatus: 'succeeded',
    },
    history: [
      ...order.history,
      {
        ...entry(ORDER_STATUS.CANCELLED, 2, 'staff'),
        actorName: 'Ольга М.',
        comment: 'Адрес доставки вне зоны',
      },
    ],
    actions: NO_ACTIONS,
  };
}
