import { expect, test } from '@playwright/test';
import { getTooltipPortalTarget, tooltipPlacement } from './tooltip-placement';

const VIEWPORT = { width: 1440, height: 900 };

test('should place tooltip to the right of trigger centered vertically when space fits', () => {
  const rect = { top: 200, bottom: 244, left: 14, right: 58, width: 44, height: 44 };
  const panel = { width: 120, height: 36 };

  expect(tooltipPlacement(rect, panel, VIEWPORT)).toEqual({
    top: 204,
    left: 68,
  });
});

test('should flip to left of trigger when right edge overflows viewport', () => {
  const rect = { top: 200, bottom: 244, left: 1350, right: 1394, width: 44, height: 44 };
  const panel = { width: 140, height: 36 };

  expect(tooltipPlacement(rect, panel, VIEWPORT)).toEqual({
    top: 204,
    left: 1200,
  });
});

test('should clamp vertical placement within viewport margins near bottom or top edges', () => {
  const topTrigger = { top: 0, bottom: 20, left: 20, right: 64, width: 44, height: 20 };
  const bottomTrigger = { top: 870, bottom: 898, left: 20, right: 64, width: 44, height: 28 };
  const panel = { width: 100, height: 40 };

  expect(tooltipPlacement(topTrigger, panel, VIEWPORT).top).toBe(8);
  expect(tooltipPlacement(bottomTrigger, panel, VIEWPORT).top).toBe(852);
});

test('should target open dialog ancestor when present and fall back to document body', () => {
  const fakeBody = {} as HTMLElement;
  const fakeDialog = { tagName: 'DIALOG' } as unknown as HTMLElement;
  const insideDialog = { closest: () => fakeDialog } as unknown as HTMLElement;
  const outsideDialog = { closest: () => null } as unknown as HTMLElement;

  expect(getTooltipPortalTarget(insideDialog, fakeBody)).toBe(fakeDialog);
  expect(getTooltipPortalTarget(outsideDialog, fakeBody)).toBe(fakeBody);
  expect(getTooltipPortalTarget(null, fakeBody)).toBe(fakeBody);
});
