import { expect, test } from '@playwright/test';
import {
  clampSplitPanelWidth,
  computeSplitPanelBounds,
  type SplitPanelBounds,
} from './split-panel';

const TEST_BOUNDS: SplitPanelBounds = {
  defaultWidth: 400,
  minWidth: 320,
  maxWidth: 560,
  minSecondaryWidth: 420,
  handleReserve: 8,
  step: 16,
  fastStep: 48,
};

test('should compute split panel bounds respecting secondary panel minimum and container width', () => {
  expect(computeSplitPanelBounds(null, TEST_BOUNDS)).toEqual({ minWidth: 320, maxWidth: 560 });
  expect(computeSplitPanelBounds(1200, TEST_BOUNDS)).toEqual({ minWidth: 320, maxWidth: 560 });
  expect(computeSplitPanelBounds(900, TEST_BOUNDS)).toEqual({ minWidth: 320, maxWidth: 472 });
  expect(computeSplitPanelBounds(700, TEST_BOUNDS)).toEqual({ minWidth: 320, maxWidth: 320 });
  expect(computeSplitPanelBounds(300, TEST_BOUNDS)).toEqual({ minWidth: 292, maxWidth: 292 });
});

test('should clamp split panel width to computed bounds and fallback to default for non-finite numbers', () => {
  expect(clampSplitPanelWidth(200, 1200, TEST_BOUNDS)).toBe(320);
  expect(clampSplitPanelWidth(700, 1200, TEST_BOUNDS)).toBe(560);
  expect(clampSplitPanelWidth(500, 860, TEST_BOUNDS)).toBe(432);
  expect(clampSplitPanelWidth(Number.NaN, 1200, TEST_BOUNDS)).toBe(400);
});
