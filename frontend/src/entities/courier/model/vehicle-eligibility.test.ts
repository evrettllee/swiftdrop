import { expect, test } from '@playwright/test';
import { VEHICLE_TYPE, type CourierMe } from '@/shared/api';
import { COURIER_PROFILE_STATUS } from './courier-profile';
import {
  COURIER_VEHICLE_EDIT_BLOCK_REASON,
  getCourierVehicleBlockMessage,
  getCourierVehicleEligibility,
} from './vehicle-eligibility';

const BASE_COURIER: CourierMe = {
  isAvailable: false,
  activeOrderId: null,
  vehicle: {
    type: VEHICLE_TYPE.BICYCLE,
    brand: null,
    model: null,
    licensePlate: null,
  },
  ratingAverage: null,
  ratingCount: 0,
  autoOfflineAt: null,
};

test('should allow vehicle onboarding or editing only when courier is offline without active order', () => {
  expect(getCourierVehicleEligibility(COURIER_PROFILE_STATUS.READY, BASE_COURIER)).toEqual({
    canChange: true,
    isOnboarding: false,
  });

  expect(
    getCourierVehicleEligibility(COURIER_PROFILE_STATUS.READY, { ...BASE_COURIER, vehicle: null }),
  ).toEqual({
    canChange: true,
    isOnboarding: true,
  });
});

test('should block vehicle edits with explicit non-empty Russian explanations for shift, order, transition, and load errors', () => {
  const onShift = getCourierVehicleEligibility(COURIER_PROFILE_STATUS.READY, {
    ...BASE_COURIER,
    isAvailable: true,
  });
  expect(onShift).toEqual({
    canChange: false,
    isOnboarding: false,
    reason: COURIER_VEHICLE_EDIT_BLOCK_REASON.ON_SHIFT,
  });
  if (!onShift.canChange) {
    expect(getCourierVehicleBlockMessage(onShift.reason)).toBe(
      'Чтобы изменить транспорт, завершите смену.',
    );
  }

  expect(
    getCourierVehicleEligibility(COURIER_PROFILE_STATUS.READY, {
      ...BASE_COURIER,
      isAvailable: true,
      activeOrderId: 77,
    }),
  ).toEqual({
    canChange: false,
    isOnboarding: false,
    reason: COURIER_VEHICLE_EDIT_BLOCK_REASON.ACTIVE_ORDER,
  });

  expect(getCourierVehicleEligibility(COURIER_PROFILE_STATUS.READY, BASE_COURIER, true)).toEqual({
    canChange: false,
    isOnboarding: false,
    reason: COURIER_VEHICLE_EDIT_BLOCK_REASON.SHIFT_TRANSITION,
  });

  expect(getCourierVehicleEligibility(COURIER_PROFILE_STATUS.ERROR, null)).toEqual({
    canChange: false,
    isOnboarding: false,
    reason: COURIER_VEHICLE_EDIT_BLOCK_REASON.PROFILE_UNAVAILABLE,
  });

  expect(getCourierVehicleEligibility(COURIER_PROFILE_STATUS.LOADING, BASE_COURIER)).toEqual({
    canChange: false,
    isOnboarding: false,
    reason: COURIER_VEHICLE_EDIT_BLOCK_REASON.LOADING,
  });
});
