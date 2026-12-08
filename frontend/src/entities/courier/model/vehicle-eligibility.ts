import type { CourierMe } from '@/shared/api';
import { COURIER_PROFILE_STATUS, type CourierProfileStatus } from './courier-profile';

export const COURIER_VEHICLE_EDIT_BLOCK_REASON = {
  LOADING: 'loading',
  PROFILE_UNAVAILABLE: 'profile-unavailable',
  ON_SHIFT: 'on-shift',
  ACTIVE_ORDER: 'active-order',
  SHIFT_TRANSITION: 'shift-transition',
} as const;

export type CourierVehicleEditBlockReason =
  (typeof COURIER_VEHICLE_EDIT_BLOCK_REASON)[keyof typeof COURIER_VEHICLE_EDIT_BLOCK_REASON];

export type CourierVehicleEligibility =
  | { canChange: true; isOnboarding: boolean }
  | { canChange: false; isOnboarding: boolean; reason: CourierVehicleEditBlockReason };

const BLOCK_MESSAGES: Record<CourierVehicleEditBlockReason, string> = {
  [COURIER_VEHICLE_EDIT_BLOCK_REASON.LOADING]: 'Проверяем статус смены.',
  [COURIER_VEHICLE_EDIT_BLOCK_REASON.PROFILE_UNAVAILABLE]:
    'Не удалось проверить статус смены. Обновите страницу и попробуйте ещё раз.',
  [COURIER_VEHICLE_EDIT_BLOCK_REASON.ON_SHIFT]: 'Чтобы изменить транспорт, завершите смену.',
  [COURIER_VEHICLE_EDIT_BLOCK_REASON.ACTIVE_ORDER]:
    'Во время выполнения заказа транспорт менять нельзя.',
  [COURIER_VEHICLE_EDIT_BLOCK_REASON.SHIFT_TRANSITION]: 'Дождитесь смены статуса на линии.',
};

export function getCourierVehicleBlockMessage(reason: CourierVehicleEditBlockReason): string {
  return BLOCK_MESSAGES[reason];
}

export function getCourierVehicleEligibility(
  status: CourierProfileStatus,
  profile: CourierMe | null,
  isShiftTransitionPending = false,
): CourierVehicleEligibility {
  if (status === COURIER_PROFILE_STATUS.LOADING) {
    return {
      canChange: false,
      isOnboarding: false,
      reason: COURIER_VEHICLE_EDIT_BLOCK_REASON.LOADING,
    };
  }

  if (profile === null) {
    return {
      canChange: false,
      isOnboarding: false,
      reason: COURIER_VEHICLE_EDIT_BLOCK_REASON.PROFILE_UNAVAILABLE,
    };
  }

  const isOnboarding = profile.vehicle === null;

  if (profile.activeOrderId !== null) {
    return {
      canChange: false,
      isOnboarding,
      reason: COURIER_VEHICLE_EDIT_BLOCK_REASON.ACTIVE_ORDER,
    };
  }

  if (isShiftTransitionPending) {
    return {
      canChange: false,
      isOnboarding,
      reason: COURIER_VEHICLE_EDIT_BLOCK_REASON.SHIFT_TRANSITION,
    };
  }

  if (profile.isAvailable) {
    return {
      canChange: false,
      isOnboarding,
      reason: COURIER_VEHICLE_EDIT_BLOCK_REASON.ON_SHIFT,
    };
  }

  return { canChange: true, isOnboarding };
}
