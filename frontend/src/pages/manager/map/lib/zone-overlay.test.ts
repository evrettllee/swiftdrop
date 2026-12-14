import { expect, test } from '@playwright/test';
import { resolveOverlayStatus, ZONE_OVERLAY_STATUS } from './zone-overlay';

test('should return idle while zone overlay is disabled', () => {
  expect(resolveOverlayStatus(false, false, true, false, 0, 0, false, true)).toBe(
    ZONE_OVERLAY_STATUS.IDLE,
  );
});

test('should report loading until zone list and active polygons settle', () => {
  expect(resolveOverlayStatus(true, true, false, false, 0, 0, false, false)).toBe(
    ZONE_OVERLAY_STATUS.LOADING,
  );
  expect(resolveOverlayStatus(true, false, false, true, 2, 1, false, false)).toBe(
    ZONE_OVERLAY_STATUS.LOADING,
  );
});

test('should distinguish empty, complete failure, partial failure, and ready states', () => {
  expect(resolveOverlayStatus(true, false, false, true, 0, 0, true, false)).toBe(
    ZONE_OVERLAY_STATUS.EMPTY,
  );
  expect(resolveOverlayStatus(true, false, true, false, 0, 0, true, false)).toBe(
    ZONE_OVERLAY_STATUS.FAILED,
  );
  expect(resolveOverlayStatus(true, false, false, true, 2, 0, true, true)).toBe(
    ZONE_OVERLAY_STATUS.FAILED,
  );
  expect(resolveOverlayStatus(true, false, false, true, 2, 1, true, true)).toBe(
    ZONE_OVERLAY_STATUS.PARTIAL,
  );
  expect(resolveOverlayStatus(true, false, false, true, 2, 2, true, false)).toBe(
    ZONE_OVERLAY_STATUS.READY,
  );
});
