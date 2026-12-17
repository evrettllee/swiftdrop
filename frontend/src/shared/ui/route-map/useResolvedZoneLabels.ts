import { useEffect, useMemo, useState } from 'react';
import { useMap } from 'react-leaflet';
import type { GeoPoint } from '@/shared/lib/geo';
import { toLatLng } from './lat-lng';
import {
  resolveVisibleZoneLabels,
  type ScreenRect,
  type ZoneLabelEntry,
} from './zone-label-placement';

const LABEL_MAP_EVENTS = 'moveend zoomend resize';
const MARKER_HALF_BOX_PX = 22;

function toObstacleRects(
  points: readonly GeoPoint[],
  project: (point: GeoPoint) => { x: number; y: number },
): ScreenRect[] {
  return points.map((point) => {
    const center = project(point);

    return {
      left: center.x - MARKER_HALF_BOX_PX,
      top: center.y - MARKER_HALF_BOX_PX,
      right: center.x + MARKER_HALF_BOX_PX,
      bottom: center.y + MARKER_HALF_BOX_PX,
    };
  });
}

export function useResolvedZoneLabels(
  entries: readonly ZoneLabelEntry[],
  requireSpace: boolean,
  obstaclePoints: readonly GeoPoint[] = [],
): ReadonlyMap<number, GeoPoint | null> {
  const map = useMap();
  const [viewportTick, setViewportTick] = useState(0);

  useEffect(() => {
    const onMapChange = () => setViewportTick((current) => current + 1);
    map.on(LABEL_MAP_EVENTS, onMapChange);

    return () => {
      map.off(LABEL_MAP_EVENTS, onMapChange);
    };
  }, [map]);

  return useMemo(() => {
    void viewportTick;
    const project = (point: GeoPoint) => map.latLngToContainerPoint(toLatLng(point));
    const obstacles = toObstacleRects(obstaclePoints, project);

    return resolveVisibleZoneLabels(entries, project, map.getSize(), {
      requireSpace,
      obstacles,
    });
  }, [map, entries, requireSpace, obstaclePoints, viewportTick]);
}
