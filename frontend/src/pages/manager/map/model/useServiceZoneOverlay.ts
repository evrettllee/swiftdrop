import { useCallback, useMemo, useState } from 'react';
import type { GeoPoint } from '@/shared/lib/geo';
import type { ManagerZone } from '@/shared/staff-api';
import { findZoneLabelAnchors } from '@/shared/ui/route-map';
import { ringOf, useZonePolygons, useZones } from '@/entities/zone';
import { resolveOverlayStatus } from '../lib/zone-overlay';

export type RenderedServiceZone = {
  zone: ManagerZone;
  ring: readonly GeoPoint[];
  anchors: readonly GeoPoint[];
};

const NO_ACTIVE_ZONES: readonly ManagerZone[] = [];
const NO_RENDERED_ZONES: readonly RenderedServiceZone[] = [];

export function useServiceZoneOverlay() {
  const [isEnabled, setIsEnabled] = useState(false);
  const { zones, isLoading: isListLoading, isFailed: isListFailed, reload } = useZones(isEnabled);
  const activeZones = useMemo(
    () => (zones === null ? NO_ACTIVE_ZONES : zones.filter((zone) => zone.isActive)),
    [zones],
  );
  const {
    cache,
    isSettled,
    hasFailed: hasPolygonFailure,
    retry: retryPolygons,
  } = useZonePolygons(isEnabled ? activeZones : null);
  const rendered = useMemo<readonly RenderedServiceZone[]>(
    () =>
      isEnabled
        ? activeZones.flatMap((zone) => {
            const ring = ringOf(zone, cache);

            return ring === null ? [] : [{ zone, ring, anchors: findZoneLabelAnchors(ring) }];
          })
        : NO_RENDERED_ZONES,
    [isEnabled, activeZones, cache],
  );

  const toggle = useCallback(() => {
    const next = !isEnabled;
    setIsEnabled(next);

    if (next && hasPolygonFailure) {
      retryPolygons();
    }
  }, [isEnabled, hasPolygonFailure, retryPolygons]);

  const retry = useCallback(() => {
    if (isListFailed || zones === null) {
      reload();
    }

    if (hasPolygonFailure) {
      retryPolygons();
    }
  }, [isListFailed, zones, reload, hasPolygonFailure, retryPolygons]);

  const status = resolveOverlayStatus(
    isEnabled,
    isListLoading,
    isListFailed,
    zones !== null,
    activeZones.length,
    rendered.length,
    isSettled,
    hasPolygonFailure,
  );

  return { isEnabled, rendered, status, toggle, retry };
}

export type ServiceZoneOverlay = ReturnType<typeof useServiceZoneOverlay>;
