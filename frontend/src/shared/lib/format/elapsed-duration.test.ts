import { expect, test } from '@playwright/test';
import { MS_PER_MINUTE } from '@/shared/config';
import {
  elapsedMsBetween,
  formatElapsedFromMinutes,
  formatElapsedFromMs,
  formatElapsedFromSeconds,
} from './elapsed-duration';

const MINUTES_CASES: ReadonlyArray<
  readonly [number, string, { full?: string; omitted?: boolean }]
> = [
  [0, 'Менее минуты', {}],
  [0.9, 'Менее минуты', {}],
  [5, '5 мин', {}],
  [45, '45 мин', {}],
  [59, '59 мин', {}],
  [60, '1 ч', {}],
  [61, '1 ч 1 мин', {}],
  [95, '1 ч 35 мин', {}],
  [120, '2 ч', {}],
  [1439, '23 ч 59 мин', {}],
  [1440, '1 д', {}],
  [1445, '1 д', { full: '1 д 5 мин', omitted: true }],
  [1500, '1 д 1 ч', {}],
  [2880, '2 д', {}],
  [3180, '2 д 5 ч', {}],
  [75_561, '52 д 11 ч', { full: '52 д 11 ч 21 мин', omitted: true }],
  [74_845, '51 д 23 ч', { full: '51 д 23 ч 25 мин', omitted: true }],
  [71_991, '49 д 23 ч', { full: '49 д 23 ч 51 мин', omitted: true }],
];

test('should format adaptive elapsed durations across minute, hour, and day boundaries', () => {
  for (const [minutes, compact, { full = compact, omitted = false }] of MINUTES_CASES) {
    expect(formatElapsedFromMinutes(minutes)).toEqual({
      compact,
      compactLowercase: minutes < 1 ? 'менее минуты' : compact,
      full,
      hasOmittedUnits: omitted,
    });
  }
});

test('should truncate seconds and milliseconds cleanly and convert units explicitly', () => {
  expect(formatElapsedFromSeconds(59)).toMatchObject({ compact: 'Менее минуты' });
  expect(formatElapsedFromSeconds(3600 + 60)).toMatchObject({ compact: '1 ч 1 мин' });
  expect(formatElapsedFromMs(95 * MS_PER_MINUTE + 59_000)).toMatchObject({ compact: '1 ч 35 мин' });
  expect(elapsedMsBetween(new Date(10_000), 8_000)).toBe(0);
});

test('should return null safely for missing, negative, or non-finite duration values', () => {
  for (const invalid of [
    null,
    undefined,
    -1,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ]) {
    expect(formatElapsedFromMinutes(invalid)).toBeNull();
    expect(formatElapsedFromSeconds(invalid)).toBeNull();
    expect(formatElapsedFromMs(invalid)).toBeNull();
  }

  expect(elapsedMsBetween(null, 10_000)).toBeNull();
  expect(elapsedMsBetween(undefined, 10_000)).toBeNull();
  expect(elapsedMsBetween(new Date('invalid'), 10_000)).toBeNull();
  expect(elapsedMsBetween(new Date(10_000), Number.NaN)).toBeNull();
});
