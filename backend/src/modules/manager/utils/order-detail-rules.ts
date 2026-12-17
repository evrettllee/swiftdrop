import {
  MANUAL_ASSIGNMENT_DEADLINE_MS,
  STAFF_ASSIGNABLE_STATUSES,
  STAFF_AUTO_ASSIGN_RESTARTABLE_STATUSES,
  STAFF_CANCELLABLE_STATUSES,
  STAFF_MODERATION_STATUSES,
  STAFF_REASSIGNABLE_STATUSES,
} from '@/common/constants/orders.constants';
import { ORDER_STATUS, type OrderStatus } from '@/common/enums/order-status.enum';
import { ROLE, type RoleName } from '@/common/enums/role.enum';
import {
  activeAutoSearchEndsAt,
  activeModerationExpiresAt,
  isAutoSearchExpired,
  isManualAssignmentExpired,
  isModerationExpired,
} from '@/common/utils/order-assignment-deadline';
import { ORDER_ACTOR, type OrderActor } from '../constants/manager-orders.constants';
import type { ManagerOrderActions } from '../dto/manager-order-details.dto';

function isIn(statuses: readonly OrderStatus[], status: OrderStatus): boolean {
  return statuses.includes(status);
}

export function toActions(
  status: OrderStatus,
  paidAt: Date | null = null,
  confirmedAt: Date | null = null,
  now: Date = new Date(),
  confirmBlocked: boolean = false,
): ManagerOrderActions {
  const moderationExpired = isModerationExpired(paidAt, now);
  const deadlineExpired = paidAt === null || isManualAssignmentExpired(paidAt, now);
  const autoSearchExpired = isAutoSearchExpired(paidAt, confirmedAt, now);

  return {
    canConfirm: isIn(STAFF_MODERATION_STATUSES, status) && !moderationExpired && !confirmBlocked,
    canReject: isIn(STAFF_MODERATION_STATUSES, status) && !moderationExpired,
    canAssign: isIn(STAFF_ASSIGNABLE_STATUSES, status) && confirmedAt !== null && !deadlineExpired,
    canReassign: isIn(STAFF_REASSIGNABLE_STATUSES, status),
    canRestartAutoAssign:
      isIn(STAFF_AUTO_ASSIGN_RESTARTABLE_STATUSES, status) &&
      confirmedAt !== null &&
      !deadlineExpired &&
      !autoSearchExpired,
    canCancel: isIn(STAFF_CANCELLABLE_STATUSES, status),
  };
}

export function nextActionsChangeAt(
  status: OrderStatus,
  paidAt: Date | null,
  confirmedAt: Date | null = null,
  now: Date = new Date(),
): Date | null {
  if (paidAt === null) {
    return null;
  }

  const actions = toActions(status, paidAt, confirmedAt, now);

  if (actions.canConfirm) {
    return activeModerationExpiresAt(status, paidAt);
  }

  if (actions.canRestartAutoAssign) {
    return activeAutoSearchEndsAt(ORDER_STATUS.CONFIRMED, paidAt, confirmedAt);
  }

  return actions.canAssign ? new Date(paidAt.getTime() + MANUAL_ASSIGNMENT_DEADLINE_MS) : null;
}

export function toActor(changedBy: number | null, role: RoleName | null): OrderActor {
  if (changedBy === null || role === null) {
    return ORDER_ACTOR.SYSTEM;
  }

  if (role === ROLE.CLIENT) {
    return ORDER_ACTOR.CLIENT;
  }

  return role === ROLE.COURIER ? ORDER_ACTOR.COURIER : ORDER_ACTOR.STAFF;
}
