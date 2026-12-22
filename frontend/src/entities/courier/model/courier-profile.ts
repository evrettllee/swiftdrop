import { useEffect } from 'react';
import { create } from 'zustand';
import type { CourierMe, CourierVehicle } from '@/shared/api';
import { useAuthStore } from '@/shared/session';
import { getCourierMe } from '../api/get-courier-me';
import { resetAutoOfflineNoticeMemory } from './auto-offline-notice';
import { setCourierPosition } from './courier-position';

export const COURIER_PROFILE_STATUS = {
  LOADING: 'loading',
  READY: 'ready',
  ERROR: 'error',
} as const;

export type CourierProfileStatus =
  (typeof COURIER_PROFILE_STATUS)[keyof typeof COURIER_PROFILE_STATUS];

type CourierProfileState = {
  status: CourierProfileStatus;
  profile: CourierMe | null;
  isShiftTransitionPending: boolean;
};

const INITIAL_STATE: CourierProfileState = {
  status: COURIER_PROFILE_STATUS.LOADING,
  profile: null,
  isShiftTransitionPending: false,
};

const useCourierProfileStore = create<CourierProfileState>()(() => INITIAL_STATE);
let refreshInFlight: { epoch: number; promise: Promise<boolean> } | null = null;

export function useCourierProfile(): CourierMe | null {
  return useCourierProfileStore((state) => state.profile);
}

export function useCourierProfileStatus(): CourierProfileStatus {
  return useCourierProfileStore((state) => state.status);
}

export function useCourierShiftTransitionPending(): boolean {
  return useCourierProfileStore((state) => state.isShiftTransitionPending);
}

export function setCourierShiftTransitionPending(isPending: boolean): void {
  useCourierProfileStore.setState({ isShiftTransitionPending: isPending });
}

export function getCourierProfile(): CourierMe | null {
  return useCourierProfileStore.getState().profile;
}

export async function loadCourierProfile(signal?: AbortSignal): Promise<void> {
  const epoch = useAuthStore.getState().sessionEpoch;
  useCourierProfileStore.setState({ status: COURIER_PROFILE_STATUS.LOADING });

  try {
    const profile = await getCourierMe(signal);
    if (signal?.aborted === true || useAuthStore.getState().sessionEpoch !== epoch) {
      return;
    }
    useCourierProfileStore.setState({ status: COURIER_PROFILE_STATUS.READY, profile });
  } catch {
    if (signal?.aborted !== true && useAuthStore.getState().sessionEpoch === epoch) {
      useCourierProfileStore.setState({ status: COURIER_PROFILE_STATUS.ERROR, profile: null });
    }
  }
}

export function refreshCourierProfile(): Promise<boolean> {
  const epoch = useAuthStore.getState().sessionEpoch;
  if (refreshInFlight !== null && refreshInFlight.epoch === epoch) {
    return refreshInFlight.promise;
  }
  const promise = getCourierMe()
    .then(
      (profile) => {
        if (useAuthStore.getState().sessionEpoch !== epoch) return false;
        useCourierProfileStore.setState({ status: COURIER_PROFILE_STATUS.READY, profile });
        return true;
      },
      () => false,
    )
    .finally(() => {
      if (refreshInFlight?.promise === promise) refreshInFlight = null;
    });
  refreshInFlight = { epoch, promise };
  return promise;
}

// The profile the backend answered with, for example after a change of the line.
export function setCourierProfile(profile: CourierMe): void {
  useCourierProfileStore.setState({ status: COURIER_PROFILE_STATUS.READY, profile });
}

export function setCourierAutoOffline(autoOfflineAt: string): void {
  useCourierProfileStore.setState(({ profile }) => {
    if (profile === null || profile.activeOrderId !== null) {
      return { profile };
    }

    return {
      status: COURIER_PROFILE_STATUS.READY,
      profile: { ...profile, isAvailable: false, autoOfflineAt },
    };
  });
  setCourierPosition(null);
}

// The vehicle the backend saved: the profile is not loaded again for it.
export function setCourierVehicle(vehicle: CourierVehicle): void {
  useCourierProfileStore.setState(({ profile }) => ({
    profile: profile === null ? null : { ...profile, vehicle },
  }));
}

export function dropActiveOrder(orderId: number): void {
  useCourierProfileStore.setState(({ profile }) => ({
    profile:
      profile === null || profile.activeOrderId !== orderId
        ? profile
        : { ...profile, activeOrderId: null },
  }));
}

export function resetCourierSessionState(): void {
  refreshInFlight = null;
  useCourierProfileStore.setState(INITIAL_STATE);
  setCourierPosition(null);
  resetAutoOfflineNoticeMemory();
}

// Loads the profile while the cabinet is open and forgets it (and the position) when the cabinet is
// left, so the next user of the tab never sees them.
export function useCourierProfileLoader(): void {
  const userId = useAuthStore((state) => state.user?.userId ?? null);
  const sessionEpoch = useAuthStore((state) => state.sessionEpoch);

  useEffect(() => {
    const controller = new AbortController();

    void loadCourierProfile(controller.signal);

    return () => {
      controller.abort();
      resetCourierSessionState();
    };
  }, [userId, sessionEpoch]);
}
