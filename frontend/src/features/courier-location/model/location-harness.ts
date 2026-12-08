import type { GeoPoint } from '@/shared/lib/geo';
import type { GeoProblem } from '../config/geolocation';
import { createLocationLifecycle } from './location-lifecycle';
import type { CapturedPoint } from './location-state';

export type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
};

export function createDeferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });

  return { promise, resolve };
}

export const POINT_A = { latitude: 53.9, longitude: 27.56 };
export const POINT_B = { latitude: 53.91, longitude: 27.57 };
export const POINT_C = { latitude: 53.92, longitude: 27.58 };
export const FRESH_MS = 120_000;

export function setupLocationHarness(initialNow = 1_000_000) {
  let currentNow = initialNow;
  const reads: Array<Deferred<CapturedPoint | GeoProblem>> = [];
  const sent: GeoPoint[] = [];
  const storeUpdates: Array<GeoPoint | null> = [];
  let sendDeferred: Deferred<void> | null = null;
  let latestSnapshot = {
    point: null as GeoPoint | null,
    problem: null as GeoProblem | null,
    isChecking: false,
  };

  const controller = createLocationLifecycle({
    freshMs: FRESH_MS,
    now: () => currentNow,
    readPoint: () => {
      const next = createDeferred<CapturedPoint | GeoProblem>();
      reads.push(next);
      return next.promise;
    },
    sendPoint: async (point) => {
      sent.push(point);
      if (sendDeferred !== null) {
        await sendDeferred.promise;
      }
    },
    onStorePoint: (point) => {
      storeUpdates.push(point);
    },
    onSnapshot: (snapshot) => {
      latestSnapshot = snapshot;
    },
  });

  return {
    controller,
    reads,
    sent,
    storeUpdates,
    snapshot: () => latestSnapshot,
    advanceNow: (deltaMs: number) => {
      currentNow += deltaMs;
    },
    blockSend: () => {
      sendDeferred = createDeferred<void>();
      return sendDeferred;
    },
  };
}
