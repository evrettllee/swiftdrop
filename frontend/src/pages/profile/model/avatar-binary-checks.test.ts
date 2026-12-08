import { expect, test } from '@playwright/test';
import {
  detectAvatarMagicFormat,
  isAnimatedPngBytes,
  isAnimatedWebpBytes,
  isHeicBytes,
} from './avatar-binary-checks';
import { areAvatarDimensionsValid, readHeaderDimensions } from './avatar-binary-dimensions';

function toBytes(parts: number[]): Uint8Array {
  return new Uint8Array(parts);
}

test('should detect JPEG, PNG, WebP magic headers and reject SVG/HEIC signatures', () => {
  expect(detectAvatarMagicFormat(toBytes([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
  expect(detectAvatarMagicFormat(toBytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(
    'png',
  );
  expect(
    detectAvatarMagicFormat(
      toBytes([0x52, 0x49, 0x46, 0x46, 0x20, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]),
    ),
  ).toBe('webp');
  expect(detectAvatarMagicFormat(new TextEncoder().encode('<svg/>'))).toBeNull();

  const heicHeader = new Uint8Array(20);
  heicHeader.set([0, 0, 0, 20], 0);
  heicHeader.set(new TextEncoder().encode('ftypheic'), 4);
  expect(detectAvatarMagicFormat(heicHeader)).toBeNull();
  expect(isHeicBytes(heicHeader)).toBe(true);
});

test('should reject animated PNG and animated WebP containers', () => {
  const animatedPng = toBytes([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 8, 0x61, 0x63, 0x54, 0x4c, 0, 0, 0, 2,
    0, 0, 0, 0, 0, 0, 0, 0,
  ]);
  expect(isAnimatedPngBytes(animatedPng)).toBe(true);

  const vp8xAnimated = toBytes([
    0x52, 0x49, 0x46, 0x46, 26, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58, 10, 0, 0,
    0, 0x02, 0, 0, 0, 10, 0, 0, 10, 0, 0,
  ]);
  expect(isAnimatedWebpBytes(vp8xAnimated)).toBe(true);
});

test('should parse PNG, WebP VP8X, and JPEG SOF0 dimensions and enforce 8192px and 25MP limits', () => {
  const pngHeader = toBytes([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0x04,
    0x00, 0, 0, 0x03, 0x00,
  ]);
  expect(readHeaderDimensions(pngHeader, 'png')).toEqual({ width: 1024, height: 768 });

  const webpVp8x = toBytes([
    0x52, 0x49, 0x46, 0x46, 26, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58, 10, 0, 0,
    0, 0x00, 0, 0, 0, 0xff, 0x01, 0x00, 0x00, 0x02, 0x00,
  ]);
  expect(readHeaderDimensions(webpVp8x, 'webp')).toEqual({ width: 512, height: 513 });

  const jpegSof0 = toBytes([
    0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 0x02, 0x58, 0x03, 0x20, 3, 1, 0x11, 0,
  ]);
  expect(readHeaderDimensions(jpegSof0, 'jpeg')).toEqual({ width: 800, height: 600 });

  expect(areAvatarDimensionsValid(8192, 3000)).toBe(true);
  expect(areAvatarDimensionsValid(8193, 100)).toBe(false);
  expect(areAvatarDimensionsValid(5001, 5000)).toBe(false);
  expect(areAvatarDimensionsValid(0, 100)).toBe(false);
});
