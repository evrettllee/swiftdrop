import type { LatLngTuple, Point } from 'leaflet';
import type { RouteLine } from '@/shared/lib/route-lines';
import {
  MAP_FIT_PADDING_BOTTOM_MAX,
  MAP_FIT_PADDING_BOTTOM_MIN,
  MAP_FIT_PADDING_BOTTOM_RATIO,
  MAP_FIT_PADDING_TOP_MAX,
  MAP_FIT_PADDING_TOP_MIN,
  MAP_FIT_PADDING_TOP_RATIO,
  MAP_FIT_PADDING_X_MAX,
  MAP_FIT_PADDING_X_MIN,
  MAP_FIT_PADDING_X_RESERVE,
  MAP_TAG_BOTTOM_CLEARANCE,
  MAP_TAG_COLLISION_X,
  MAP_TAG_COLLISION_Y,
} from './map';
import { toLatLng } from './lat-lng';

export type MarkerFitPadding = {
  side: number;
  top: number;
  bottom: number;
};

export type MarkerTagDirection = 'top' | 'bottom';

export type MarkerTagDirections = {
  pickup: MarkerTagDirection;
  delivery: MarkerTagDirection;
};

// Every point of the lines: a road may go well outside the box of the route points.
export function linePoints(lines: RouteLine[]): LatLngTuple[] {
  return lines.flatMap(({ points }) => points.map(toLatLng));
}

// The lines a map has, by kind: the map is fitted again when a line appears or goes, not when it
// only moves with the courier.
export function linesShapeKey(lines: RouteLine[]): string {
  return lines.map(({ kind }) => kind).join();
}

export function computeMarkerFitPadding(size: Pick<Point, 'x' | 'y'>): MarkerFitPadding {
  const maxHorizontal = Math.floor((size.x - MAP_FIT_PADDING_X_RESERVE) / 2);
  const side = Math.min(MAP_FIT_PADDING_X_MAX, Math.max(MAP_FIT_PADDING_X_MIN, maxHorizontal));
  const top = Math.min(
    MAP_FIT_PADDING_TOP_MAX,
    Math.max(MAP_FIT_PADDING_TOP_MIN, Math.floor(size.y * MAP_FIT_PADDING_TOP_RATIO)),
  );
  const bottom = Math.min(
    MAP_FIT_PADDING_BOTTOM_MAX,
    Math.max(MAP_FIT_PADDING_BOTTOM_MIN, Math.floor(size.y * MAP_FIT_PADDING_BOTTOM_RATIO)),
  );

  return { side, top, bottom };
}

export function resolveMarkerTagDirections(
  pickupPoint: Pick<Point, 'x' | 'y'> | null,
  deliveryPoint: Pick<Point, 'x' | 'y'> | null,
  mapHeight: number,
): MarkerTagDirections {
  if (pickupPoint === null || deliveryPoint === null) {
    return { pickup: 'top', delivery: 'top' };
  }

  const overlapsHorizontally = Math.abs(pickupPoint.x - deliveryPoint.x) < MAP_TAG_COLLISION_X;
  const overlapsVertically = Math.abs(pickupPoint.y - deliveryPoint.y) < MAP_TAG_COLLISION_Y;

  if (!overlapsHorizontally || !overlapsVertically) {
    return { pickup: 'top', delivery: 'top' };
  }

  const lowerIsPickup = pickupPoint.y >= deliveryPoint.y;
  const lowerY = lowerIsPickup ? pickupPoint.y : deliveryPoint.y;

  if (lowerY + MAP_TAG_BOTTOM_CLEARANCE > mapHeight) {
    return { pickup: 'top', delivery: 'top' };
  }

  return lowerIsPickup
    ? { pickup: 'bottom', delivery: 'top' }
    : { pickup: 'top', delivery: 'bottom' };
}
