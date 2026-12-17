import type { GeoPoint } from '@/shared/lib/geo';

const MIN_COS_LAT = 0.05;
const RADIANS_PER_DEGREE = Math.PI / 180;
const DEGENERATE_RING_SIZE = 3;
const GRID_STEPS = 6;
const REFINEMENT_STEPS = 3;
const MIN_AREA = 1e-12;
const MIN_ANCHOR_SPACING_RATIO = 0.22;
const MAX_ANCHOR_CANDIDATES = 5;

type PlanarPoint = { x: number; y: number };
type ScoredPoint = { point: PlanarPoint; dist: number };
type BBox = { minX: number; maxX: number; minY: number; maxY: number };

function cosFactor(ring: readonly GeoPoint[]): number {
  const meanLat = ring.reduce((sum, point) => sum + point.latitude, 0) / ring.length;

  return Math.max(MIN_COS_LAT, Math.cos(meanLat * RADIANS_PER_DEGREE));
}

function boundingBox(points: readonly PlanarPoint[]): BBox {
  return points.reduce<BBox>(
    (box, point) => ({
      minX: Math.min(box.minX, point.x),
      maxX: Math.max(box.maxX, point.x),
      minY: Math.min(box.minY, point.y),
      maxY: Math.max(box.maxY, point.y),
    }),
    { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity },
  );
}

function segmentDistSq(p: PlanarPoint, a: PlanarPoint, b: PlanarPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;

  if (lenSq === 0) {
    return (p.x - a.x) ** 2 + (p.y - a.y) ** 2;
  }

  const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));

  return (p.x - (a.x + t * dx)) ** 2 + (p.y - (a.y + t * dy)) ** 2;
}

function signedDistance(point: PlanarPoint, poly: readonly PlanarPoint[]): number {
  let inside = false;
  let minSq = Infinity;

  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i];
    const b = poly[j];

    if (a.y > point.y !== b.y > point.y) {
      const intersectX = ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x;

      if (point.x < intersectX) {
        inside = !inside;
      }
    }

    minSq = Math.min(minSq, segmentDistSq(point, a, b));
  }

  return (inside ? 1 : -1) * Math.sqrt(minSq);
}

function areaCentroid(poly: readonly PlanarPoint[]): PlanarPoint | null {
  let twiceArea = 0;
  let cx = 0;
  let cy = 0;

  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[j];
    const b = poly[i];
    const cross = a.x * b.y - b.x * a.y;
    twiceArea += cross;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }

  return Math.abs(twiceArea) < MIN_AREA
    ? null
    : { x: cx / (3 * twiceArea), y: cy / (3 * twiceArea) };
}

function sampleGrid(box: BBox, steps: number): PlanarPoint[] {
  const points: PlanarPoint[] = [];

  for (let gx = 0; gx < steps; gx += 1) {
    const x = box.minX + ((gx + 0.5) / steps) * (box.maxX - box.minX);

    for (let gy = 0; gy < steps; gy += 1) {
      points.push({ x, y: box.minY + ((gy + 0.5) / steps) * (box.maxY - box.minY) });
    }
  }

  return points;
}

function scoreInside(points: readonly PlanarPoint[], poly: readonly PlanarPoint[]): ScoredPoint[] {
  return points
    .map((point) => ({ point, dist: signedDistance(point, poly) }))
    .filter(({ dist }) => dist > 0);
}

function pickSpacedAnchors(candidates: readonly ScoredPoint[], minGapSq: number): PlanarPoint[] {
  const chosen: PlanarPoint[] = [];

  for (const { point } of candidates.toSorted((left, right) => right.dist - left.dist)) {
    const far = chosen.every(
      (item) => (point.x - item.x) ** 2 + (point.y - item.y) ** 2 >= minGapSq,
    );

    if (chosen.length === 0 || far) {
      chosen.push(point);

      if (chosen.length >= MAX_ANCHOR_CANDIDATES) {
        break;
      }
    }
  }

  return chosen;
}

function averagePoint(ring: readonly GeoPoint[]): GeoPoint {
  const sum = ring.reduce(
    (acc, point) => ({
      latitude: acc.latitude + point.latitude,
      longitude: acc.longitude + point.longitude,
    }),
    { latitude: 0, longitude: 0 },
  );

  return { latitude: sum.latitude / ring.length, longitude: sum.longitude / ring.length };
}

export function findZoneLabelAnchors(ring: readonly GeoPoint[]): GeoPoint[] {
  if (ring.length === 0) {
    return [];
  }

  if (ring.length < DEGENERATE_RING_SIZE) {
    return [averagePoint(ring)];
  }

  const scale = cosFactor(ring);
  const poly = ring.map((point) => ({ x: point.longitude * scale, y: point.latitude }));
  const box = boundingBox(poly);
  const center = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
  const centroid = areaCentroid(poly);
  const coarse = scoreInside(
    [center, ...(centroid === null ? [] : [centroid]), ...sampleGrid(box, GRID_STEPS)],
    poly,
  ).toSorted((left, right) => right.dist - left.dist);

  if (coarse.length === 0) {
    return [averagePoint(ring)];
  }

  const best = coarse[0].point;
  const halfX = (box.maxX - box.minX) / (GRID_STEPS * 2);
  const halfY = (box.maxY - box.minY) / (GRID_STEPS * 2);
  const localBox = {
    minX: best.x - halfX,
    maxX: best.x + halfX,
    minY: best.y - halfY,
    maxY: best.y + halfY,
  };
  const minGapSq =
    (Math.max(box.maxX - box.minX, box.maxY - box.minY) * MIN_ANCHOR_SPACING_RATIO) ** 2;
  const anchors = pickSpacedAnchors(
    [...coarse, ...scoreInside(sampleGrid(localBox, REFINEMENT_STEPS), poly)],
    minGapSq,
  );

  return anchors.map((point) => ({ latitude: point.y, longitude: point.x / scale }));
}
