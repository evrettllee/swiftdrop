import type { Map as LeafletMap } from 'leaflet';
import { useEffect, useRef } from 'react';
import { usePrefersReducedMotion } from '@/shared/lib/dom';
import type { GeoPoint } from '@/shared/lib/geo';
import { toLatLng } from './lat-lng';
import { MAP_ZOOM } from './map';
import { isMapAttached } from './map-lifecycle';

export type MapCamera = {
  center: GeoPoint;
  zoom: number;
};

export type MapFocusTarget = {
  point: GeoPoint;
  seq: number;
};

const MOVE_END_EVENT = 'moveend';
const ZOOM_END_EVENT = 'zoomend';

export function useMapCamera(
  map: LeafletMap | null,
  focusTarget: MapFocusTarget | null = null,
  onCameraChange?: (camera: MapCamera) => void,
): void {
  const prefersReducedMotion = usePrefersReducedMotion();
  const lastFocusSeq = useRef<number | null>(null);
  const onChangeRef = useRef(onCameraChange);

  useEffect(() => {
    onChangeRef.current = onCameraChange;
  }, [onCameraChange]);

  useEffect(() => {
    if (map === null) {
      return undefined;
    }

    const notify = () => {
      if (!isMapAttached(map)) {
        return;
      }

      const center = map.getCenter();

      onChangeRef.current?.({
        center: { latitude: center.lat, longitude: center.lng },
        zoom: map.getZoom(),
      });
    };

    map.on(MOVE_END_EVENT, notify);
    map.on(ZOOM_END_EVENT, notify);

    return () => {
      map.off(MOVE_END_EVENT, notify);
      map.off(ZOOM_END_EVENT, notify);
    };
  }, [map]);

  useEffect(() => {
    if (!isMapAttached(map) || focusTarget === null || focusTarget.seq === lastFocusSeq.current) {
      return;
    }

    lastFocusSeq.current = focusTarget.seq;
    map.invalidateSize({ animate: false });
    map.setView(toLatLng(focusTarget.point), Math.max(map.getZoom(), MAP_ZOOM.FOCUS), {
      animate: !prefersReducedMotion,
    });
  }, [map, focusTarget, prefersReducedMotion]);
}
