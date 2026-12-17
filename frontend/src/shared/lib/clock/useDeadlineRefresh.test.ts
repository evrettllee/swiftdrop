import { expect, test } from '@playwright/test';
import { earliestDeadlineOf } from './useDeadlineRefresh';

test('should return null when no non-null deadline is provided', () => {
  expect(earliestDeadlineOf([])).toBeNull();
  expect(earliestDeadlineOf([null, undefined, null])).toBeNull();
});

test('should return the earliest non-null deadline as a Date instance', () => {
  const early = new Date('2026-10-30T12:08:00.000Z');
  const middle = new Date('2026-10-30T12:10:00.000Z');
  const late = new Date('2026-10-30T12:20:00.000Z');

  expect(earliestDeadlineOf([null, late, early, undefined, middle])).toEqual(early);
});
