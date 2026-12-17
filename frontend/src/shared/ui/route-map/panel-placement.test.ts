import { expect, test } from '@playwright/test';
import { type PanelRect, resolveAnchoredPanelPlace } from './panel-placement';

const OFFSET = 24;
const MARGIN = 8;
const PANEL = { width: 320, height: 260 };
const MAP = { width: 1000, height: 700 };
const ATTRIBUTION: PanelRect = { left: 8, top: 666, right: 190, bottom: 692 };

function overlapsAttribution(place: { left: number; top: number }): boolean {
  return (
    place.left < ATTRIBUTION.right + MARGIN &&
    place.left + PANEL.width + MARGIN > ATTRIBUTION.left &&
    place.top < ATTRIBUTION.bottom + MARGIN &&
    place.top + PANEL.height + MARGIN > ATTRIBUTION.top
  );
}

test('should keep default right-below placement when center anchor has no collision', () => {
  expect(
    resolveAnchoredPanelPlace(MAP, { x: 400, y: 250 }, PANEL, OFFSET, MARGIN, ATTRIBUTION),
  ).toEqual({
    left: 424,
    top: 274,
  });
});

test('should avoid attribution overlap for lower-left and lower-right corner anchors', () => {
  const lowerLeft = resolveAnchoredPanelPlace(
    MAP,
    { x: 80, y: 610 },
    PANEL,
    OFFSET,
    MARGIN,
    ATTRIBUTION,
  );
  expect(overlapsAttribution(lowerLeft)).toBe(false);
  expect(lowerLeft.top).toBeGreaterThanOrEqual(MARGIN);
  expect(lowerLeft.left).toBeGreaterThanOrEqual(MARGIN);

  const lowerRight = resolveAnchoredPanelPlace(
    MAP,
    { x: 930, y: 630 },
    PANEL,
    OFFSET,
    MARGIN,
    ATTRIBUTION,
  );
  expect(lowerRight.left + PANEL.width).toBeLessThanOrEqual(MAP.width - MARGIN);
  expect(lowerRight.top + PANEL.height).toBeLessThanOrEqual(MAP.height - MARGIN);
  expect(overlapsAttribution(lowerRight)).toBe(false);
});

test('should avoid top-right controls and preserve side clearance on compact split maps', () => {
  const topRight = resolveAnchoredPanelPlace(
    MAP,
    { x: 910, y: 80 },
    PANEL,
    OFFSET,
    MARGIN,
    ATTRIBUTION,
  );
  expect(topRight.left + PANEL.width).toBeLessThanOrEqual(MAP.width - 64);
  expect(topRight.top).toBeGreaterThanOrEqual(MARGIN);

  const compactSplit = { width: 550, height: 400 };
  const compactAttr: PanelRect = { left: 8, top: 366, right: 190, bottom: 392 };
  const compactPlace = resolveAnchoredPanelPlace(
    compactSplit,
    { x: 180, y: 260 },
    { width: 320, height: 220 },
    OFFSET,
    MARGIN,
    compactAttr,
  );
  expect(compactPlace.left).toBeGreaterThanOrEqual(204);
});
