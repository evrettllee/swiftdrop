import type { GeoPoint } from '@/shared/lib/geo';

export type ScreenPoint = { x: number; y: number };
export type ScreenRect = { left: number; top: number; right: number; bottom: number };

export type ZoneLabelEntry = {
  id: number;
  ring: readonly GeoPoint[];
  anchors: readonly GeoPoint[];
  label: string;
  priority: number;
  areaKm2: number;
  isPrioritized?: boolean;
};

type ResolveOptions = { requireSpace: boolean; obstacles?: readonly ScreenRect[] };
type Projector = (point: GeoPoint) => ScreenPoint;

const LABEL_CHAR_WIDTH_PX = 7.2;
const LABEL_BASE_PADDING_PX = 12;
const LABEL_MIN_WIDTH_PX = 48;
const LABEL_MAX_WIDTH_PX = 180;
const LABEL_HEIGHT_PX = 22;
const LABEL_GAP_PX = 4;
const EDGE_MARGIN_PX = 8;
const CONTROLS_WIDTH_PX = 72;
const CONTROLS_HEIGHT_PX = 224;
const BOTTOM_CLEARANCE_PX = 44;
const MIN_OVERLAY_HEIGHT_PX = 28;
const MIN_OVERLAY_WIDTH_PX = 52;
const MIN_OVERLAY_WIDTH_RATIO = 0.55;

function overlaps(a: ScreenRect, b: ScreenRect, gap = 0): boolean {
  return (
    a.left < b.right + gap &&
    a.right + gap > b.left &&
    a.top < b.bottom + gap &&
    a.bottom + gap > b.top
  );
}

function labelWidthOf(label: string): number {
  const raw = label.length * LABEL_CHAR_WIDTH_PX + LABEL_BASE_PADDING_PX;

  return Math.min(Math.max(raw, LABEL_MIN_WIDTH_PX), LABEL_MAX_WIDTH_PX);
}

function rectAt(point: ScreenPoint, width: number): ScreenRect {
  return {
    left: point.x - width / 2,
    top: point.y - LABEL_HEIGHT_PX / 2,
    right: point.x + width / 2,
    bottom: point.y + LABEL_HEIGHT_PX / 2,
  };
}

function hasEnoughSpace(
  entry: ZoneLabelEntry,
  project: Projector,
  mapSize: ScreenPoint,
  labelWidth: number,
): boolean {
  const projected = entry.ring.map(project);
  const minX = Math.max(0, Math.min(...projected.map((p) => p.x)));
  const maxX = Math.min(mapSize.x, Math.max(...projected.map((p) => p.x)));
  const minY = Math.max(0, Math.min(...projected.map((p) => p.y)));
  const maxY = Math.min(mapSize.y, Math.max(...projected.map((p) => p.y)));
  const width = maxX - minX;
  const height = maxY - minY;

  return (
    width > 0 &&
    height >= MIN_OVERLAY_HEIGHT_PX &&
    width >= Math.max(MIN_OVERLAY_WIDTH_PX, labelWidth * MIN_OVERLAY_WIDTH_RATIO)
  );
}

function pickAnchor(
  entry: ZoneLabelEntry,
  project: Projector,
  mapSize: ScreenPoint,
  labelWidth: number,
  requireSpace: boolean,
  blocked: readonly ScreenRect[],
  placed: readonly ScreenRect[],
): { anchor: GeoPoint; rect: ScreenRect } | null {
  for (const anchor of entry.anchors) {
    const rect = rectAt(project(anchor), labelWidth);
    const inView =
      rect.left >= EDGE_MARGIN_PX &&
      rect.right <= mapSize.x - EDGE_MARGIN_PX &&
      rect.top >= EDGE_MARGIN_PX &&
      rect.bottom <= mapSize.y - EDGE_MARGIN_PX;

    if (
      inView &&
      !blocked.some((b) => overlaps(rect, b)) &&
      !placed.some((p) => overlaps(rect, p, LABEL_GAP_PX))
    ) {
      return { anchor, rect };
    }
  }

  if (!requireSpace) {
    for (const anchor of entry.anchors) {
      const rect = rectAt(project(anchor), labelWidth);

      if (!placed.some((p) => overlaps(rect, p, LABEL_GAP_PX))) {
        return { anchor, rect };
      }
    }

    const fallback = entry.anchors[0];

    return fallback === undefined
      ? null
      : { anchor: fallback, rect: rectAt(project(fallback), labelWidth) };
  }

  return null;
}

export function resolveVisibleZoneLabels(
  entries: readonly ZoneLabelEntry[],
  project: Projector,
  mapSize: ScreenPoint,
  options: ResolveOptions,
): Map<number, GeoPoint | null> {
  const result = new Map<number, GeoPoint | null>();

  if (mapSize.x <= 0 || mapSize.y <= 0) {
    entries.forEach((entry) =>
      result.set(entry.id, options.requireSpace ? null : (entry.anchors[0] ?? null)),
    );

    return result;
  }

  const blocked: ScreenRect[] = [
    { left: mapSize.x - CONTROLS_WIDTH_PX, top: 0, right: mapSize.x, bottom: CONTROLS_HEIGHT_PX },
    ...(options.requireSpace
      ? [{ left: 0, top: mapSize.y - BOTTOM_CLEARANCE_PX, right: mapSize.x, bottom: mapSize.y }]
      : []),
    ...(options.obstacles ?? []),
  ];
  const sorted = entries.toSorted(
    (a, b) =>
      Number(Boolean(b.isPrioritized)) - Number(Boolean(a.isPrioritized)) ||
      b.priority - a.priority ||
      a.areaKm2 - b.areaKm2 ||
      a.id - b.id,
  );
  const placed: ScreenRect[] = [];

  for (const entry of sorted) {
    const labelWidth = labelWidthOf(entry.label);
    const allowLabel = !options.requireSpace || hasEnoughSpace(entry, project, mapSize, labelWidth);
    const chosen = allowLabel
      ? pickAnchor(entry, project, mapSize, labelWidth, options.requireSpace, blocked, placed)
      : null;

    if (chosen !== null) {
      placed.push(chosen.rect);
    }

    result.set(entry.id, chosen?.anchor ?? null);
  }

  return result;
}
