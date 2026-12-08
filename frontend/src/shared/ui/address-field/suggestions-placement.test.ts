import { expect, test } from '@playwright/test';
import {
  calculateSuggestionsPosition,
  getSuggestionsPortalTarget,
  SUGGESTIONS_PLACEMENT,
} from './suggestions-placement';

const DESKTOP_VIEWPORT = { width: 1440, height: 900 };
const MOBILE_VIEWPORT = { width: 375, height: 844 };

test('should open suggestions below input when sufficient space exists', () => {
  const result = calculateSuggestionsPosition({
    anchor: { top: 200, bottom: 244, left: 480, width: 432 },
    panelHeight: 220,
    viewport: DESKTOP_VIEWPORT,
  });

  expect(result).toEqual({
    top: 248,
    left: 480,
    width: 432,
    maxHeight: 288,
    direction: SUGGESTIONS_PLACEMENT.BOTTOM,
  });
});

test('should flip suggestions above input when viewport bottom space is insufficient', () => {
  const result = calculateSuggestionsPosition({
    anchor: { top: 720, bottom: 764, left: 480, width: 432 },
    panelHeight: 240,
    viewport: DESKTOP_VIEWPORT,
  });

  expect(result).toEqual({
    top: 476,
    left: 480,
    width: 432,
    maxHeight: 288,
    direction: SUGGESTIONS_PLACEMENT.TOP,
  });
});

test('should avoid covering dialog action buttons by flipping above or clamping downward height', () => {
  const flippedInsideDialog = calculateSuggestionsPosition({
    anchor: { top: 440, bottom: 484, left: 480, width: 432 },
    panelHeight: 260,
    viewport: DESKTOP_VIEWPORT,
    actionsTop: 650,
  });

  expect(flippedInsideDialog.direction).toBe(SUGGESTIONS_PLACEMENT.TOP);
  expect(flippedInsideDialog.top + 260).toBeLessThanOrEqual(440);

  const clampedAboveActions = calculateSuggestionsPosition({
    anchor: { top: 120, bottom: 164, left: 480, width: 432 },
    panelHeight: 420,
    viewport: DESKTOP_VIEWPORT,
    actionsTop: 420,
  });

  expect(clampedAboveActions.direction).toBe(SUGGESTIONS_PLACEMENT.BOTTOM);
  expect(clampedAboveActions.top + clampedAboveActions.maxHeight).toBeLessThan(420);
});

test('should clamp width and horizontal position inside mobile viewport margins', () => {
  const result = calculateSuggestionsPosition({
    anchor: { top: 460, bottom: 504, left: 2, width: 400 },
    panelHeight: 340,
    viewport: MOBILE_VIEWPORT,
    actionsTop: 680,
  });

  expect(result.left).toBe(8);
  expect(result.width).toBe(359);
  expect(result.direction).toBe(SUGGESTIONS_PLACEMENT.TOP);
  expect(result.maxHeight).toBeLessThanOrEqual(288);
});

test('should portal inside open dialog ancestor and return null outside dialogs', () => {
  const openDialog = { tagName: 'DIALOG' } as unknown as Element;
  const insideDialog = { closest: () => openDialog } as unknown as Element;
  const outsideDialog = { closest: () => null } as unknown as Element;

  expect(getSuggestionsPortalTarget(insideDialog)).toBe(openDialog);
  expect(getSuggestionsPortalTarget(outsideDialog)).toBeNull();
  expect(getSuggestionsPortalTarget(null)).toBeNull();
});
