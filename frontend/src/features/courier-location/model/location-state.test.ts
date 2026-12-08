import { expect, test } from '@playwright/test';
import {
  isCapturedPointFresh,
  resolveCapturedAt,
  resolveCourierDisplayPoint,
  shouldAcceptCapturedPoint,
} from './location-state';

const MINSK = { latitude: 53.9, longitude: 27.5667 };
const OTHER = { latitude: 53.91, longitude: 27.58 };
const TWO_MINUTES_MS = 120_000;

test('should return latest acquired coordinates immediately when courier is available', () => {
  expect(resolveCourierDisplayPoint(MINSK, null, true)).toEqual(MINSK);
  expect(resolveCourierDisplayPoint(MINSK, OTHER, true)).toEqual(MINSK);
});

test('should fall back to last-known store coordinates immediately while fresh fix is pending', () => {
  expect(resolveCourierDisplayPoint(null, OTHER, true)).toEqual(OTHER);
});

test('should return null when courier is offline or no valid coordinates exist yet', () => {
  expect(resolveCourierDisplayPoint(null, null, true)).toBeNull();
  expect(resolveCourierDisplayPoint(MINSK, OTHER, false)).toBeNull();
});

test('should preserve browser capture timestamp and clamp clock skew or invalid timestamps', () => {
  const now = 1_000_000;

  expect(resolveCapturedAt(now - 90_000, now)).toBe(now - 90_000);
  expect(resolveCapturedAt(now + 15_000, now)).toBe(now);
  expect(resolveCapturedAt(0, now)).toBe(now);
  expect(resolveCapturedAt(Number.NaN, now)).toBe(now);
});

test('should reject cached coordinates older than freshness window even when just received', () => {
  const now = 1_000_000;

  expect(
    isCapturedPointFresh({ point: MINSK, capturedAt: now - 30_000 }, now, TWO_MINUTES_MS),
  ).toBe(true);
  expect(
    isCapturedPointFresh({ point: MINSK, capturedAt: now - TWO_MINUTES_MS }, now, TWO_MINUTES_MS),
  ).toBe(true);
  expect(
    isCapturedPointFresh({ point: MINSK, capturedAt: now - 180_000 }, now, TWO_MINUTES_MS),
  ).toBe(false);
});

test('should reject older captured coordinates from overwriting newer coordinates', () => {
  const newer = { point: MINSK, capturedAt: 20_000 };
  const older = { point: OTHER, capturedAt: 10_000 };
  const equalOrNewer = { point: OTHER, capturedAt: 20_000 };

  expect(shouldAcceptCapturedPoint(null, older)).toBe(true);
  expect(shouldAcceptCapturedPoint(newer, older)).toBe(false);
  expect(shouldAcceptCapturedPoint(newer, equalOrNewer)).toBe(true);
});
