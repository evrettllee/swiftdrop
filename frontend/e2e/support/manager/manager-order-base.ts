import { ORDER_STATUS, type OrderStatus } from '../../../src/shared/api/endpoints/order';
import type { ManagerOrderActions } from '../../../src/shared/staff-api/manager-order';
import { fromFixedNow } from '../clock';

export const MINUTE = 60_000;
export const COURIER_ID = 12;

export function minutesAgo(minutes: number): string {
  return fromFixedNow(-minutes * MINUTE).toISOString();
}

export function minutesAhead(minutes: number): string {
  return fromFixedNow(minutes * MINUTE).toISOString();
}

export const POINT = { city: 'Минск', house: '120', apartment: null };

export function entry(status: OrderStatus, minutes: number, actor = 'system') {
  return {
    status,
    changedAt: minutesAgo(minutes),
    actor,
    actorName: null as string | null,
    comment: null as string | null,
  };
}

export function offer(courierId: number, name: string, status: string, minutes: number) {
  return {
    round: 1,
    courier: { id: courierId, name, vehicleType: 'car' },
    status,
    pickupEtaSec: 6 * 60,
    offeredAt: minutesAgo(minutes),
    respondedAt: null,
  };
}

export const BASE_PAYMENT = {
  refundStatus: null as string | null,
  refundRequiresReview: false,
  refundFailureCode: null as string | null,
};

export const NO_ACTIONS: ManagerOrderActions = {
  canConfirm: false,
  canReject: false,
  canAssign: false,
  canReassign: false,
  canRestartAutoAssign: false,
  canCancel: false,
};

export const INITIAL_HISTORY = [
  entry(ORDER_STATUS.PENDING, 41, 'client'),
  entry(ORDER_STATUS.CONFIRMED, 40),
  entry(ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT, 35),
];

export const INITIAL_OFFERS = [
  offer(1, 'Дмитрий Соколов', 'expired', 40),
  offer(2, 'Алина Гордей', 'declined', 39),
  offer(3, 'Никита Волчек', 'revoked', 38),
];
