import { useCallback, useEffect, useRef, useState } from 'react';
import { refreshCourierProfile, setCourierPosition, useCourierPosition } from '@/entities/courier';
import { MS_PER_SECOND } from '@/shared/config';
import {
  type LocationAck,
  LOCATION_UPDATE_REJECTION,
  sendCourierLocation,
} from '@/shared/realtime';
import { POSITION_FRESH_MS } from '../config/geolocation';
import { getCurrentCapturedPoint } from '../lib/geolocation';
import {
  createLocationLifecycle,
  type LocationLifecycle,
  type LocationSnapshot,
} from './location-lifecycle';
import { type CapturedPoint, resolveCourierDisplayPoint } from './location-state';
import { usePositionWatch } from './usePositionWatch';

const LOCATION_SEND_INTERVAL_MS = 6 * MS_PER_SECOND;

const EMPTY_SNAPSHOT: LocationSnapshot = {
  point: null,
  problem: null,
  isChecking: false,
};

function isAccepted(ack: LocationAck | null): boolean {
  if (ack?.ok === false && ack.reason === LOCATION_UPDATE_REJECTION.OFF_SHIFT) {
    void refreshCourierProfile();
  }

  return ack?.ok === true;
}

function createCourierLifecycle(
  onSnapshot: (snapshot: LocationSnapshot) => void,
): LocationLifecycle {
  return createLocationLifecycle({
    freshMs: POSITION_FRESH_MS,
    now: () => Date.now(),
    readPoint: getCurrentCapturedPoint,
    sendPoint: async (point) => {
      isAccepted(await sendCourierLocation(point));
    },
    onStorePoint: setCourierPosition,
    onSnapshot,
  });
}

export function useLocationSharing(
  isAvailable: boolean,
  isConnected: boolean,
  ownerId: number | null = null,
) {
  const [snapshot, setSnapshot] = useState<LocationSnapshot>(EMPTY_SNAPSHOT);
  const storePoint = useCourierPosition();
  const lifecycleRef = useRef<LocationLifecycle | null>(null);

  useEffect(() => {
    const lifecycle = createCourierLifecycle(setSnapshot);
    lifecycleRef.current = lifecycle;

    return () => {
      lifecycle.dispose();
      lifecycleRef.current = null;
    };
  }, []);

  useEffect(() => {
    lifecycleRef.current?.sync({ isAvailable, isConnected, ownerId });
  }, [isAvailable, isConnected, ownerId]);

  usePositionWatch(isAvailable, LOCATION_SEND_INTERVAL_MS, {
    onPosition: (captured) => lifecycleRef.current?.onWatchPosition(captured),
    onDenied: () => lifecycleRef.current?.onDenied(),
    onTick: () => void lifecycleRef.current?.onTick(),
  });

  const sendNow = useCallback(async (sent: CapturedPoint): Promise<void> => {
    await lifecycleRef.current?.sendNow(sent);
  }, []);

  const recheck = useCallback(async (): Promise<void> => {
    await lifecycleRef.current?.recheck();
  }, []);

  const reset = useCallback(() => {
    lifecycleRef.current?.reset();
  }, []);

  const point = resolveCourierDisplayPoint(snapshot.point, storePoint, isAvailable);

  return {
    point,
    problem: snapshot.problem,
    isChecking: snapshot.isChecking,
    sendNow,
    recheck,
    reset,
  };
}

export type LocationSharing = ReturnType<typeof useLocationSharing>;
