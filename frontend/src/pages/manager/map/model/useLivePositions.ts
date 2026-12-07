import { useEffect, useEffectEvent, useState } from 'react';
import {
  onTypedSocketEvent,
  SOCKET_EVENTS,
  STAFF_COURIER_EVENT_KIND,
} from '@/shared/realtime';
import type { PositionUpdate } from '../lib/live-couriers';

export function useLivePositions(
  loadedIds: ReadonlySet<number>,
): ReadonlyMap<number, PositionUpdate> {
  const [updates, setUpdates] = useState<ReadonlyMap<number, PositionUpdate>>(() => new Map());
  const isLoaded = useEffectEvent((courierId: number) => loadedIds.has(courierId));

  useEffect(() => {
    const stopLocation = onTypedSocketEvent(
      SOCKET_EVENTS.STAFF_COURIER_LOCATION,
      ({ courierId, lat, lng }) => {
        if (isLoaded(courierId)) {
          setUpdates((previous) =>
            new Map(previous).set(courierId, { lat, lng, seenAt: Date.now() }),
          );
        }
      },
    );
    const stopShift = onTypedSocketEvent(SOCKET_EVENTS.STAFF_COURIER, ({ courierId, kind }) => {
      if (kind === STAFF_COURIER_EVENT_KIND.OFFLINE) {
        setUpdates((previous) => {
          if (!previous.has(courierId)) {
            return previous;
          }

          const next = new Map(previous);
          next.delete(courierId);

          return next;
        });
      }
    });

    return () => {
      stopLocation();
      stopShift();
    };
  }, []);

  return updates;
}
