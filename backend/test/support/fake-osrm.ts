import { MINUTES_PER_HOUR, SECONDS_PER_MINUTE } from '@/common/constants/time.constants';
import type { GeoPoint } from '@/common/schemas/geo-point.schema';
import {
  METERS_PER_KM,
  OSRM_PROFILE,
  POLYLINE_PRECISION,
} from '@/integrations/osrm/constants/osrm.constants';
import type {
  OsrmProfile,
  OsrmRoute,
  OsrmRouteGeometry,
  OsrmTrip,
} from '@/integrations/osrm/types/osrm.types';
import { encodePolyline } from '@/integrations/osrm/utils/polyline';

const EARTH_RADIUS_KM = 6371;
const HALF_CIRCLE_DEG = 180;
const HAVERSINE_FACTOR = 2;
const ROAD_DETOUR_FACTOR = 1.25;
const SECONDS_PER_HOUR = MINUTES_PER_HOUR * SECONDS_PER_MINUTE;
const MIN_DURATION_SEC = 60;
const MIN_ROUTE_POINTS = 2;
const FIRST_LEG_POINT_COUNT = 2;

const PROFILE_SPEED_KMH: Record<OsrmProfile, number> = {
  [OSRM_PROFILE.CAR]: 36,
  [OSRM_PROFILE.BIKE]: 18,
  [OSRM_PROFILE.FOOT]: 5,
};

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / HALF_CIRCLE_DEG;
}

function segmentDistanceKm(from: GeoPoint, to: GeoPoint): number {
  const latDelta = toRadians(to.latitude - from.latitude);
  const lngDelta = toRadians(to.longitude - from.longitude);
  const sinHalfLat = Math.sin(latDelta / HAVERSINE_FACTOR);
  const sinHalfLng = Math.sin(lngDelta / HAVERSINE_FACTOR);
  const arc =
    sinHalfLat * sinHalfLat +
    Math.cos(toRadians(from.latitude)) * Math.cos(toRadians(to.latitude)) * sinHalfLng * sinHalfLng;
  const centralAngle = HAVERSINE_FACTOR * Math.atan2(Math.sqrt(arc), Math.sqrt(1 - arc));

  return EARTH_RADIUS_KM * centralAngle * ROAD_DETOUR_FACTOR;
}

function durationForKm(distanceKm: number, profile: OsrmProfile): number {
  if (distanceKm === 0) {
    return 0;
  }

  return Math.max(
    MIN_DURATION_SEC,
    Math.round((distanceKm / PROFILE_SPEED_KMH[profile]) * SECONDS_PER_HOUR),
  );
}

function encodeGeoPoints(points: readonly GeoPoint[]): string {
  return encodePolyline(
    points.map((point) => ({
      lat: Math.round(point.latitude * POLYLINE_PRECISION),
      lng: Math.round(point.longitude * POLYLINE_PRECISION),
    })),
  );
}

function sumPathDistanceKm(points: readonly GeoPoint[]): number {
  let distanceKm = 0;

  for (let index = 1; index < points.length; index += 1) {
    distanceKm += segmentDistanceKm(points[index - 1], points[index]);
  }

  return distanceKm;
}

export class FakeOsrmService {
  isAvailable(): boolean {
    return true;
  }

  getRoute(
    from: GeoPoint,
    to: GeoPoint,
    profile: OsrmProfile = OSRM_PROFILE.CAR,
  ): Promise<OsrmRoute> {
    const distanceKm = segmentDistanceKm(from, to);

    return Promise.resolve({ distanceKm, durationSec: durationForKm(distanceKm, profile) });
  }
}

export class FakeOsrmGeometryService {
  getRouteGeometry(
    points: readonly GeoPoint[],
    profile: OsrmProfile,
  ): Promise<OsrmRouteGeometry | null> {
    if (points.length < MIN_ROUTE_POINTS) {
      return Promise.resolve(null);
    }

    const distanceKm = sumPathDistanceKm(points);

    return Promise.resolve({
      geometry: encodeGeoPoints(points),
      distanceM: Math.round(distanceKm * METERS_PER_KM),
      durationS: durationForKm(distanceKm, profile),
    });
  }
}

export class FakeOsrmTripService {
  isAvailable(): boolean {
    return true;
  }

  getTrip(points: readonly GeoPoint[], profile: OsrmProfile): Promise<OsrmTrip | null> {
    if (points.length < MIN_ROUTE_POINTS) {
      return Promise.resolve(null);
    }

    const totalKm = sumPathDistanceKm(points);
    const firstLegKm = segmentDistanceKm(points[0], points[1]);

    return Promise.resolve({
      durationS: durationForKm(totalKm, profile),
      firstLegDurationS: durationForKm(firstLegKm, profile),
      firstLegGeometry: encodeGeoPoints(points.slice(0, FIRST_LEG_POINT_COUNT)),
    });
  }
}
