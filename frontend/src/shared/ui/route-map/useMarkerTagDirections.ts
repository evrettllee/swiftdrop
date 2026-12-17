import type { Map as LeafletMap } from 'leaflet';
import { useEffect, useState } from 'react';
import type { GeoPoint } from '@/shared/lib/geo';
import type { RouteLine } from '@/shared/lib/route-lines';
import { toLatLng } from './lat-lng';
import { isMapAttached } from './map-lifecycle';
import { type MarkerTagDirections, resolveMarkerTagDirections } from './route-bounds';

const DEFAULT_DIRECTIONS: MarkerTagDirections = { pickup: 'top', delivery: 'top' };

function computeDirections(
  map: LeafletMap | null,
  pickup: GeoPoint | null,
  delivery: GeoPoint | null,
): MarkerTagDirections {
  if (!isMapAttached(map) || pickup === null || delivery === null) {
    return DEFAULT_DIRECTIONS;
  }

  return resolveMarkerTagDirections(
    map.latLngToContainerPoint(toLatLng(pickup)),
    map.latLngToContainerPoint(toLatLng(delivery)),
    map.getSize().y,
  );
}

export function useMarkerTagDirections(
  map: LeafletMap | null,
  pickup: GeoPoint | null,
  delivery: GeoPoint | null,
  lines: RouteLine[],
): MarkerTagDirections {
  const [directions, setDirections] = useState<MarkerTagDirections>(DEFAULT_DIRECTIONS);

  useEffect(() => {
    const sync = (): void => {
      const next = computeDirections(map, pickup, delivery);
      setDirections((prev) =>
        prev.pickup === next.pickup && prev.delivery === next.delivery ? prev : next,
      );
    };

    const frameId = requestAnimationFrame(sync);

    if (map === null) {
      return () => cancelAnimationFrame(frameId);
    }

    map.on('moveend zoomend resize', sync);

    return () => {
      cancelAnimationFrame(frameId);
      map.off('moveend zoomend resize', sync);
    };
  }, [map, pickup, delivery, lines]);

  return directions;
}
