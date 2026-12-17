import { expect, test } from '@playwright/test';
import type { GeoPoint } from '@/shared/lib/geo';
import { findZoneLabelAnchors } from './zone-label-anchors';
import { resolveVisibleZoneLabels, type ZoneLabelEntry } from './zone-label-placement';

const pt = (latitude: number, longitude: number): GeoPoint => ({ latitude, longitude });
const project = (point: GeoPoint) => ({
  x: (point.longitude - 27.0) * 1000,
  y: (54.1 - point.latitude) * 1500,
});

function pointInRing(point: GeoPoint, ring: readonly GeoPoint[]): boolean {
  let inside = false;

  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[i];
    const b = ring[j];

    if (a.latitude > point.latitude !== b.latitude > point.latitude) {
      const x =
        ((b.longitude - a.longitude) * (point.latitude - a.latitude)) / (b.latitude - a.latitude) +
        a.longitude;

      if (point.longitude < x) {
        inside = !inside;
      }
    }
  }

  return inside;
}

test('should place anchor inside convex and concave U-shaped polygons', () => {
  const rect = [pt(53.92, 27.52), pt(53.92, 27.6), pt(53.88, 27.6), pt(53.88, 27.52)];
  const [rectAnchor] = findZoneLabelAnchors(rect);
  expect(rectAnchor.latitude).toBeCloseTo(53.9, 3);
  expect(rectAnchor.longitude).toBeCloseTo(27.56, 3);

  const uShape = [
    pt(53.96, 27.5),
    pt(53.96, 27.53),
    pt(53.91, 27.53),
    pt(53.91, 27.57),
    pt(53.96, 27.57),
    pt(53.96, 27.6),
    pt(53.88, 27.6),
    pt(53.88, 27.5),
  ];
  const [uAnchor] = findZoneLabelAnchors(uShape);
  expect(pointInRing(uAnchor, uShape)).toBe(true);
  expect(findZoneLabelAnchors([])).toEqual([]);
  expect(findZoneLabelAnchors([pt(53.9, 27.55)])).toEqual([pt(53.9, 27.55)]);
});

test('should place nested zone labels without overlapping each other', () => {
  const outer = [pt(53.98, 27.38), pt(53.98, 27.74), pt(53.82, 27.74), pt(53.82, 27.38)];
  const inner = [pt(53.92, 27.52), pt(53.92, 27.6), pt(53.88, 27.6), pt(53.88, 27.52)];
  const entries: ZoneLabelEntry[] = [
    {
      id: 3,
      ring: outer,
      anchors: findZoneLabelAnchors(outer),
      label: 'Минск',
      priority: 0,
      areaKm2: 348.9,
    },
    {
      id: 4,
      ring: inner,
      anchors: findZoneLabelAnchors(inner),
      label: 'Минск, центр',
      priority: 10,
      areaKm2: 21.3,
    },
  ];

  const placed = resolveVisibleZoneLabels(
    entries,
    project,
    { x: 1000, y: 600 },
    { requireSpace: true },
  );
  const outerPoint = placed.get(3);
  const innerPoint = placed.get(4);
  expect(outerPoint).not.toBeNull();
  expect(innerPoint).not.toBeNull();

  if (outerPoint && innerPoint) {
    const a = project(innerPoint);
    const b = project(outerPoint);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(24);
  }
});

test('should suppress small overlay zones and prioritize selected zone on collisions', () => {
  const tiny = [pt(53.902, 27.55), pt(53.902, 27.56), pt(53.9, 27.56), pt(53.9, 27.55)];
  const overlap = [pt(53.95, 27.5), pt(53.95, 27.62), pt(53.89, 27.62), pt(53.89, 27.5)];

  const tinyPlaced = resolveVisibleZoneLabels(
    [
      {
        id: 1,
        ring: tiny,
        anchors: findZoneLabelAnchors(tiny),
        label: 'Мини-зона',
        priority: 0,
        areaKm2: 0.2,
      },
    ],
    project,
    { x: 900, y: 600 },
    { requireSpace: true },
  );
  expect(tinyPlaced.get(1)).toBeNull();

  const collisionPlaced = resolveVisibleZoneLabels(
    [
      {
        id: 1,
        ring: overlap,
        anchors: [pt(53.92, 27.56)],
        label: 'Высокий приоритет',
        priority: 10,
        areaKm2: 10,
      },
      {
        id: 2,
        ring: overlap,
        anchors: [pt(53.92, 27.56)],
        label: 'Выбранная',
        priority: 0,
        areaKm2: 10,
        isPrioritized: true,
      },
    ],
    project,
    { x: 900, y: 600 },
    { requireSpace: true },
  );
  expect(collisionPlaced.get(2)).not.toBeNull();
  expect(collisionPlaced.get(1)).toBeNull();
});
