import { useEffect, useEffectEvent, useState } from 'react';
import { onTypedSocketEvent, SOCKET_EVENTS, STAFF_COURIER_EVENT_KIND } from '@/shared/realtime';
import type { PositionUpdate } from '../lib/live-couriers';

export function useLivePositions(
  loadedIds: ReadonlySet<number>,
): ReadonlyMap<number, PositionUpdate> {
  const [updates, setUpdates] = useState<ReadonlyMap<number, PositionUpdate>>(() => new Map());
  const isLoaded = useEffectEvent((courierId: number) => loadedIds.has(courierId));

  useEffect(() => {
    const stopLocation = onTypedSocketEvent(
      SOCKET_EVENTS.STAFF_COURIER_LOCATION,
      ({ courierId, lat, lng, at }) => {
        if (!isLoaded(courierId)) {
          return;
        }
        const rawServerAt = at.getTime();
        const serverAtMs = Number.isFinite(rawServerAt) ? rawServerAt : Date.now();
        const receivedNow = Date.now();
        setUpdates((previous) => {
          const existing = previous.get(courierId);
          if (existing !== undefined && serverAtMs <= existing.serverAtMs) {
            return previous;
          }
          return new Map(previous).set(courierId, {
            lat,
            lng,
            serverAtMs,
            seenAt: receivedNow,
          });
        });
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
