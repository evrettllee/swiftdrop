import type { ManagerOrderActions } from '@/shared/staff-api';

export const ORDER_ACTION = {
  CONFIRM: 'confirm',
  REJECT: 'reject',
  ASSIGN: 'assign',
  REASSIGN: 'reassign',
  RESTART: 'restart',
  CANCEL: 'cancel',
} as const;

export type OrderAction = (typeof ORDER_ACTION)[keyof typeof ORDER_ACTION];

export const CANDIDATE_SEARCH_DEBOUNCE_MS = 300;

export const VEHICLE_FILTER_ALL = 'all';

export function isOrderActionAllowed(actions: ManagerOrderActions, action: OrderAction): boolean {
  switch (action) {
    case ORDER_ACTION.CONFIRM:
      return actions.canConfirm;
    case ORDER_ACTION.REJECT:
      return actions.canReject;
    case ORDER_ACTION.ASSIGN:
      return actions.canAssign;
    case ORDER_ACTION.REASSIGN:
      return actions.canReassign;
    case ORDER_ACTION.RESTART:
      return actions.canRestartAutoAssign;
    case ORDER_ACTION.CANCEL:
      return actions.canCancel;
  }
}
