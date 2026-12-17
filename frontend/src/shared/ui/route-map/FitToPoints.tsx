import { type LatLngTuple, latLngBounds, type Map as LeafletMap } from 'leaflet';
import { useEffect, useEffectEvent } from 'react';
import { useMap } from 'react-leaflet';
import { usePrefersReducedMotion } from '@/shared/lib/dom';
import type { GeoPoint } from '@/shared/lib/geo';
import type { RouteLine } from '@/shared/lib/route-lines';
import { toLatLng } from './lat-lng';
import { isMapAttached } from './map-lifecycle';
import { MAP_ROUTE_LINE_FIT_PADDING, MAP_ZOOM } from './map';
import { computeMarkerFitPadding, linePoints, type MarkerFitPadding } from './route-bounds';

type FitToPointsProps = {
  pickup: GeoPoint | null;
  delivery: GeoPoint | null;
  // The line of the route, which may go outside the box of the two points.
  lines: RouteLine[];
};

const LEAFLET_RESIZE_EVENT = 'resize';

function arePointsWithinPadding(
  map: LeafletMap,
  points: LatLngTuple[],
  padding: MarkerFitPadding,
): boolean {
  const size = map.getSize();

  return points.every((point) => {
    const { x, y } = map.latLngToContainerPoint(point);

    return (
      x >= padding.side &&
      y >= padding.top &&
      x <= size.x - padding.side &&
      y <= size.y - padding.bottom
    );
  });
}

function isRouteVisibleInFrame(
  map: LeafletMap,
  markerPoints: LatLngTuple[],
  roadPoints: LatLngTuple[],
): boolean {
  const markerPadding = computeMarkerFitPadding(map.getSize());
  const linePadding: MarkerFitPadding = {
    side: MAP_ROUTE_LINE_FIT_PADDING,
    top: MAP_ROUTE_LINE_FIT_PADDING,
    bottom: MAP_ROUTE_LINE_FIT_PADDING,
  };

  return (
    arePointsWithinPadding(map, markerPoints, markerPadding) &&
    arePointsWithinPadding(map, roadPoints, linePadding)
  );
}

function applyFitToPoints(
  map: LeafletMap,
  markerPoints: LatLngTuple[],
  roadPoints: LatLngTuple[],
  animate: boolean,
): void {
  const allPoints = markerPoints.concat(roadPoints);

  if (
    !isMapAttached(map) ||
    allPoints.length === 0 ||
    isRouteVisibleInFrame(map, markerPoints, roadPoints)
  ) {
    return;
  }

  const bounds = latLngBounds(allPoints);

  if (allPoints.length === 1) {
    map.setView(bounds.getCenter(), Math.max(map.getZoom(), MAP_ZOOM.FOCUS), { animate });
    return;
  }

  const markerPadding = computeMarkerFitPadding(map.getSize());
  map.fitBounds(bounds, {
    paddingTopLeft: [markerPadding.side, markerPadding.top],
    paddingBottomRight: [markerPadding.side, markerPadding.bottom],
    maxZoom: MAP_ZOOM.FIT_MAX,
    animate,
  });
}

export function FitToPoints({ pickup, delivery, lines }: FitToPointsProps) {
  const map = useMap();
  const animate = !usePrefersReducedMotion();

  const syncRouteView = useEffectEvent((shouldAnimate: boolean) => {
    const markerPoints = [pickup, delivery]
      .filter((point): point is GeoPoint => point !== null)
      .map(toLatLng);
    const roadPoints = linePoints(lines);

    applyFitToPoints(map, markerPoints, roadPoints, shouldAnimate);
  });

  useEffect(() => {
    syncRouteView(animate);
  }, [map, pickup, delivery, lines, animate]);

  useEffect(() => {
    const handleResize = (): void => syncRouteView(false);

    map.on(LEAFLET_RESIZE_EVENT, handleResize);

    return () => {
      map.off(LEAFLET_RESIZE_EVENT, handleResize);
    };
  }, [map]);

  return null;
}
