import type { GeoPoint } from '@/shared/lib/geo';
import type { GeoProblem } from '../config/geolocation';

export type CapturedPoint = {
  point: GeoPoint;
  capturedAt: number;
};

export type LocationSnapshot = {
  point: GeoPoint | null;
  problem: GeoProblem | null;
  isChecking: boolean;
};

export type LocationConfig = {
  isAvailable: boolean;
  isConnected: boolean;
  ownerId: number | null;
};

export type LocationLifecycleDeps = {
  freshMs: number;
  now: () => number;
  readPoint: () => Promise<CapturedPoint | GeoProblem>;
  sendPoint: (point: GeoPoint) => Promise<void>;
  onStorePoint: (point: GeoPoint | null) => void;
  onSnapshot: (snapshot: LocationSnapshot) => void;
};

export type LifecycleState = {
  isDisposed: boolean;
  isAvailable: boolean;
  isConnected: boolean;
  ownerId: number | null;
  shiftEpoch: number;
  recheckToken: number;
  watchVersion: number;
  latest: CapturedPoint | null;
  receivedPoint: GeoPoint | null;
  problem: GeoProblem | null;
  isChecking: boolean;
  hasAttemptedSend: boolean;
};

export function resolveCapturedAt(timestamp: number, now: number): number {
  if (!Number.isFinite(timestamp) || timestamp <= 0) {
    return now;
  }

  return Math.min(timestamp, now);
}

export function isCapturedPointFresh(
  captured: CapturedPoint,
  now: number,
  freshMs: number,
): boolean {
  return now - captured.capturedAt <= freshMs;
}

export function shouldAcceptCapturedPoint(
  current: CapturedPoint | null,
  next: CapturedPoint,
): boolean {
  if (current === null) {
    return true;
  }

  return next.capturedAt >= current.capturedAt;
}

export function resolveCourierDisplayPoint(
  receivedPoint: GeoPoint | null,
  storePoint: GeoPoint | null,
  isAvailable: boolean,
): GeoPoint | null {
  if (!isAvailable) {
    return null;
  }

  return receivedPoint ?? storePoint;
}

export function createInitialLifecycleState(): LifecycleState {
  return {
    isDisposed: false,
    isAvailable: false,
    isConnected: false,
    ownerId: null,
    shiftEpoch: 0,
    recheckToken: 0,
    watchVersion: 0,
    latest: null,
    receivedPoint: null,
    problem: null,
    isChecking: false,
    hasAttemptedSend: false,
  };
}

export function emitLifecycleSnapshot(state: LifecycleState, deps: LocationLifecycleDeps): void {
  deps.onSnapshot({
    point: state.receivedPoint,
    problem: state.problem,
    isChecking: state.isChecking,
  });
}

export function clearShiftLifecycleState(state: LifecycleState, deps: LocationLifecycleDeps): void {
  state.shiftEpoch += 1;
  state.recheckToken += 1;
  state.watchVersion = 0;
  state.latest = null;
  state.receivedPoint = null;
  state.problem = null;
  state.isChecking = false;
  state.hasAttemptedSend = false;
  deps.onStorePoint(null);
  emitLifecycleSnapshot(state, deps);
}

export function applyCapturedPoint(
  state: LifecycleState,
  deps: LocationLifecycleDeps,
  captured: CapturedPoint,
): boolean {
  if (state.isDisposed || !shouldAcceptCapturedPoint(state.latest, captured)) {
    return false;
  }

  state.latest = captured;
  state.receivedPoint = captured.point;
  state.problem = null;
  deps.onStorePoint(captured.point);
  emitLifecycleSnapshot(state, deps);

  return true;
}
