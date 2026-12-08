import type { LatLngTuple } from 'leaflet';
import { useMemo } from 'react';
import type { GeoPoint } from '@/shared/lib/geo';
import { toLatLng } from './lat-lng';

export function useStableLatLng(point: GeoPoint | null): LatLngTuple | null {
  const latitude = point?.latitude;
  const longitude = point?.longitude;

  return useMemo(
    () =>
      latitude === undefined || longitude === undefined ? null : toLatLng({ latitude, longitude }),
    [latitude, longitude],
  );
}
