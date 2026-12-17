export type PanelSize = { width: number; height: number };
export type PanelPoint = { x: number; y: number };
export type PanelRect = { left: number; top: number; right: number; bottom: number };
export type PanelPlace = { left: number; top: number };

const CONTROLS_CLEARANCE_TOP = 216;
const CONTROLS_CLEARANCE_RIGHT = 64;
const PIN_CLEARANCE = 16;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function makeRect(left: number, top: number, size: PanelSize): PanelRect {
  return { left, top, right: left + size.width, bottom: top + size.height };
}

function rectsOverlap(a: PanelRect, b: PanelRect, gap = 0): boolean {
  return (
    a.left < b.right + gap &&
    a.right + gap > b.left &&
    a.top < b.bottom + gap &&
    a.bottom + gap > b.top
  );
}

function insideBounds(rect: PanelRect, bounds: PanelSize, margin: number): boolean {
  return (
    rect.left >= margin &&
    rect.right <= bounds.width - margin &&
    rect.top >= margin &&
    rect.bottom <= bounds.height - margin
  );
}

function buildCandidates(
  anchor: PanelPoint,
  bounds: PanelSize,
  panel: PanelSize,
  offset: number,
  margin: number,
  attribution: PanelRect | null,
) {
  const rightX = anchor.x + offset;
  const leftX = anchor.x - offset - panel.width;
  const belowY = anchor.y + offset;
  const aboveY = anchor.y - offset - panel.height;
  const preferRight = rightX + panel.width <= bounds.width - margin;
  const xs = preferRight ? [rightX, leftX] : [leftX, rightX];
  const exact = xs.flatMap((x) => [
    { left: x, top: belowY },
    { left: x, top: aboveY },
  ]);
  const clampedX = xs.map((x) => clamp(x, margin, bounds.width - panel.width - margin));
  const clamped = clampedX.flatMap((x) => [
    { left: x, top: clamp(belowY, margin, bounds.height - panel.height - margin) },
    { left: x, top: clamp(aboveY, margin, bounds.height - panel.height - margin) },
  ]);

  if (attribution !== null) {
    const clearTop = clamp(
      attribution.top - margin - panel.height,
      margin,
      bounds.height - panel.height - margin,
    );
    const clearRightX = clamp(
      attribution.right + margin,
      margin,
      bounds.width - panel.width - margin,
    );
    clamped.push(
      ...clampedX.map((x) => ({ left: x, top: clearTop })),
      { left: clearRightX, top: clamp(belowY, margin, bounds.height - panel.height - margin) },
      { left: clearRightX, top: clamp(aboveY, margin, bounds.height - panel.height - margin) },
    );
  }

  return { exact, clamped };
}

function findMatching(
  candidates: readonly PanelPlace[],
  bounds: PanelSize,
  panel: PanelSize,
  margin: number,
  predicate: (rect: PanelRect) => boolean,
): PanelPlace | null {
  for (const candidate of candidates) {
    const rect = makeRect(candidate.left, candidate.top, panel);

    if (insideBounds(rect, bounds, margin) && predicate(rect)) {
      return candidate;
    }
  }

  return null;
}

export function resolveAnchoredPanelPlace(
  bounds: PanelSize,
  anchor: PanelPoint,
  panel: PanelSize,
  offset: number,
  margin: number,
  attribution: PanelRect | null,
): PanelPlace {
  const controls: PanelRect = {
    left: bounds.width - CONTROLS_CLEARANCE_RIGHT,
    top: 0,
    right: bounds.width,
    bottom: CONTROLS_CLEARANCE_TOP,
  };
  const anchorBox: PanelRect = {
    left: anchor.x - PIN_CLEARANCE,
    top: anchor.y - PIN_CLEARANCE,
    right: anchor.x + PIN_CLEARANCE,
    bottom: anchor.y + PIN_CLEARANCE,
  };
  const { exact, clamped } = buildCandidates(anchor, bounds, panel, offset, margin, attribution);
  const avoidsAttribution = (rect: PanelRect) =>
    attribution === null || !rectsOverlap(rect, attribution, margin);
  const avoidsControls = (rect: PanelRect) => !rectsOverlap(rect, controls);
  const avoidsPin = (rect: PanelRect) => !rectsOverlap(rect, anchorBox);

  const passes: readonly [readonly PanelPlace[], (rect: PanelRect) => boolean][] = [
    [exact, (rect) => avoidsAttribution(rect) && avoidsControls(rect) && avoidsPin(rect)],
    [exact, (rect) => avoidsAttribution(rect) && avoidsPin(rect)],
    [clamped, (rect) => avoidsAttribution(rect) && avoidsPin(rect)],
    [clamped, (rect) => avoidsAttribution(rect) && avoidsControls(rect)],
    [clamped, avoidsAttribution],
  ];
  let matched: PanelPlace | null = null;

  for (const [candidates, predicate] of passes) {
    matched = findMatching(candidates, bounds, panel, margin, predicate);

    if (matched !== null) {
      break;
    }
  }

  return (
    matched ?? {
      left: clamp(anchor.x + offset, margin, bounds.width - panel.width - margin),
      top: clamp(anchor.y + offset, margin, bounds.height - panel.height - margin),
    }
  );
}
