import { expect, test } from '@playwright/test';
import {
  FakeClock,
  formatCountdownMmSs,
  getRemainingSeconds,
  getServerClockOffsetMs,
  PAGE_CLOCK,
  resetServerClock,
  startDeadlineTicks,
  syncServerClock,
} from './index';

const BASE_MS = Date.parse('2026-10-30T12:00:00.000Z');

test('should format exact MM:SS boundaries and clamp expired or invalid values', () => {
  const cases: readonly [number, number | null, string | null][] = [
    [20 * 60_000, 1200, '20:00'],
    [10 * 60_000, 600, '10:00'],
    [181_000, 181, '03:01'],
    [180_000, 180, '03:00'],
    [61_000, 61, '01:01'],
    [60_000, 60, '01:00'],
    [1_000, 1, '00:01'],
    [500, 1, '00:01'],
    [0, 0, '00:00'],
    [-5_000, 0, '00:00'],
  ];

  for (const [offsetMs, expectedSeconds, expectedText] of cases) {
    const remaining = getRemainingSeconds(new Date(BASE_MS + offsetMs), BASE_MS);
    expect(remaining).toBe(expectedSeconds);
    expect(remaining === null ? null : formatCountdownMmSs(remaining)).toBe(expectedText);
  }

  expect(getRemainingSeconds(null, BASE_MS)).toBeNull();
  expect(getRemainingSeconds(new Date(Number.NaN), BASE_MS)).toBeNull();
});

test('should tick at second boundaries, stop at expiry, and cancel cleanly', () => {
  const clock = new FakeClock(BASE_MS);
  const ticks: number[] = [];
  const stop = startDeadlineTicks(clock, [BASE_MS + 2_500], () => ticks.push(clock.now()));

  clock.advance(499);
  expect(ticks).toEqual([]);

  clock.advance(1);
  expect(ticks).toEqual([BASE_MS + 500]);

  clock.advance(1_000);
  expect(ticks).toEqual([BASE_MS + 500, BASE_MS + 1_500]);

  clock.advance(5_000);
  expect(ticks).toEqual([BASE_MS + 500, BASE_MS + 1_500, BASE_MS + 2_500]);

  stop();
  const none = new FakeClock(BASE_MS);
  const idleTicks: number[] = [];
  const stopIdle = startDeadlineTicks(none, [BASE_MS], () => idleTicks.push(none.now()));
  none.advance(10_000);
  expect(idleTicks).toEqual([]);
  stopIdle();
});

test('should adjust PAGE_CLOCK only when server skew exceeds threshold', () => {
  resetServerClock();
  try {
    syncServerClock(new Date(BASE_MS + 1_500), BASE_MS);
    expect(getServerClockOffsetMs()).toBe(0);

    syncServerClock(new Date(BASE_MS + 120_000), BASE_MS);
    expect(getServerClockOffsetMs()).toBe(120_000);
    expect(Math.abs(PAGE_CLOCK.now() - (Date.now() + 120_000))).toBeLessThan(100);
  } finally {
    resetServerClock();
  }
});
