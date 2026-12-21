import { ORDER_STATUS } from '@/shared/api';
import type { ManagerOrderDetails } from '@/shared/staff-api';

const FIXTURE_YEAR = 2026;
const FIXTURE_MONTH_INDEX = 9;
const FIXTURE_DAY = 26;
const FIXTURE_HOUR = 14;
const FIXTURE_MINUTE = 47;

export const START_MS = new Date(
  FIXTURE_YEAR,
  FIXTURE_MONTH_INDEX,
  FIXTURE_DAY,
  FIXTURE_HOUR,
  FIXTURE_MINUTE,
).getTime();
export const MINUTE = 60_000;

export function at(minutes: number): Date {
  return new Date(START_MS + minutes * MINUTE);
}

const POINT = {
  city: 'Минск',
  street: 'ул. Кирова',
  house: '8',
  apartment: null,
  latitude: 53.9,
  longitude: 27.55,
};

export const BASE_HISTORY: ManagerOrderDetails['history'] = [
  {
    status: ORDER_STATUS.PENDING,
    changedAt: at(0),
    actor: 'client',
    actorName: null,
    comment: null,
  },
  {
    status: ORDER_STATUS.CONFIRMED,
    changedAt: at(1),
    actor: 'system',
    actorName: null,
    comment: null,
  },
];

const BASE_MANAGER_ORDER: ManagerOrderDetails = {
  id: 48231,
  status: ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT,
  createdAt: at(0),
  paidAt: at(1),
  confirmedAt: at(1),
  statusChangedAt: at(6),
  finishedAt: null,
  estimatedDeliveryAt: null,
  client: {
    id: 7,
    name: 'Виктор Шуляк',
    avatarUrl: null,
    phone: '+375259041162',
    email: 'v@mail.by',
  },
  courier: null,
  recipient: { name: 'Светлана Шуляк', phone: '+375294056318' },
  route: { from: POINT, to: POINT },
  parcel: { weight: 2.5, length: 35, width: 25, height: 15, fragile: false },
  pricing: {
    price: 12.3,
    coefficient: 1,
    distanceKm: 9.41,
    estimatedMinutes: 27,
    tariffName: 'Минск, стандарт',
  },
  payment: {
    state: 'paid',
    paidAt: at(1),
    refundedAt: null,
    refundStatus: null,
    refundRequiresReview: false,
    refundFailureCode: null,
  },
  history: [
    ...BASE_HISTORY,
    {
      status: ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT,
      changedAt: at(6),
      actor: 'system',
      actorName: null,
      comment: null,
    },
  ],
  offers: [],
  tickets: [],
  review: null,
  actions: {
    canConfirm: false,
    canReject: false,
    canAssign: true,
    canReassign: false,
    canRestartAutoAssign: true,
    canCancel: true,
  },
  serverNow: at(6),
  confirmationExpiresAt: null,
  autoSearchEndsAt: null,
  assignmentExpiresAt: null,
  actionsExpireAt: null,
  rejectionReason: null,
};

export function managerOrder(patch: Partial<ManagerOrderDetails> = {}): ManagerOrderDetails {
  return {
    ...BASE_MANAGER_ORDER,
    ...patch,
  };
}
