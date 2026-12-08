import { expect, test } from '@playwright/test';
import {
  clampAvatarCrop,
  computeDisplayMetrics,
  computeExportSourceRect,
  INITIAL_AVATAR_CROP,
  isDefaultAvatarCrop,
  MAX_AVATAR_ZOOM,
  MIN_AVATAR_ZOOM,
  panCropByScreenDelta,
  setCropZoom,
} from './avatar-crop-math';

test('should initialize centered cover crop without blank edges for landscape and portrait images', () => {
  const landscape = { width: 1600, height: 800 };
  const portrait = { width: 600, height: 1200 };

  expect(computeExportSourceRect(INITIAL_AVATAR_CROP, landscape)).toEqual({
    sx: 400,
    sy: 0,
    sw: 800,
    sh: 800,
  });
  expect(computeExportSourceRect(INITIAL_AVATAR_CROP, portrait)).toEqual({
    sx: 0,
    sy: 300,
    sw: 600,
    sh: 600,
  });
  expect(isDefaultAvatarCrop(INITIAL_AVATAR_CROP)).toBe(true);
});

test('should clamp pan and zoom cleanly within image bounds and preserve composition across stage sizes', () => {
  const image = { width: 1600, height: 800 };
  const zoomed = setCropZoom(INITIAL_AVATAR_CROP, image, 2);
  expect(zoomed.zoom).toBe(2);
  expect(isDefaultAvatarCrop(zoomed)).toBe(false);

  const clampedOver = clampAvatarCrop(
    { zoom: MAX_AVATAR_ZOOM + 5, centerX: -2, centerY: 3 },
    image,
  );
  expect(clampedOver.zoom).toBe(MAX_AVATAR_ZOOM);
  const rect = computeExportSourceRect(clampedOver, image);
  expect(rect.sx).toBeGreaterThanOrEqual(0);
  expect(rect.sy).toBeGreaterThanOrEqual(0);
  expect(rect.sx + rect.sw).toBeLessThanOrEqual(image.width);
  expect(rect.sy + rect.sh).toBeLessThanOrEqual(image.height);

  const pannedDesktop = panCropByScreenDelta(zoomed, image, 288, -72, 36);
  const mobileMetrics = computeDisplayMetrics(pannedDesktop, image, 240);
  expect(mobileMetrics.offsetX).toBeLessThanOrEqual(0);
  expect(mobileMetrics.offsetY).toBeLessThanOrEqual(0);
  expect(mobileMetrics.offsetX + mobileMetrics.renderWidth).toBeGreaterThanOrEqual(240);
  expect(mobileMetrics.offsetY + mobileMetrics.renderHeight).toBeGreaterThanOrEqual(240);

  const zoomedOut = setCropZoom(pannedDesktop, image, 0.2);
  expect(zoomedOut.zoom).toBe(MIN_AVATAR_ZOOM);

  const shortMobileMetrics = computeDisplayMetrics(pannedDesktop, image, 248);
  const desktopMetrics = computeDisplayMetrics(pannedDesktop, image, 336);
  const scaleRatio = 248 / 336;
  expect(shortMobileMetrics.renderWidth).toBeCloseTo(desktopMetrics.renderWidth * scaleRatio, 6);
  expect(shortMobileMetrics.offsetX).toBeCloseTo(desktopMetrics.offsetX * scaleRatio, 6);
  expect(shortMobileMetrics.offsetY).toBeCloseTo(desktopMetrics.offsetY * scaleRatio, 6);
});
