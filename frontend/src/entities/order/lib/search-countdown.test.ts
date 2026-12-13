import { expect, test } from '@playwright/test';
import { COUNTDOWN_URGENCY, formatDeadlineCountdown } from './search-countdown';

const NOW_MS = Date.parse('2026-10-30T12:00:00.000Z');

test('should classify urgency thresholds cleanly across MM:SS boundaries', () => {
  expect(formatDeadlineCountdown(new Date(NOW_MS + 181_000), NOW_MS, true)).toEqual({
    text: '03:01',
    urgency: COUNTDOWN_URGENCY.NORMAL,
    isExpired: false,
  });
  expect(formatDeadlineCountdown(new Date(NOW_MS + 180_000), NOW_MS, true)).toEqual({
    text: '03:00',
    urgency: COUNTDOWN_URGENCY.WARNING,
    isExpired: false,
  });
  expect(formatDeadlineCountdown(new Date(NOW_MS + 61_000), NOW_MS, true)).toEqual({
    text: '01:01',
    urgency: COUNTDOWN_URGENCY.WARNING,
    isExpired: false,
  });
  expect(formatDeadlineCountdown(new Date(NOW_MS + 60_000), NOW_MS, true)).toEqual({
    text: '01:00',
    urgency: COUNTDOWN_URGENCY.CRITICAL,
    isExpired: false,
  });
  expect(formatDeadlineCountdown(new Date(NOW_MS + 1_000), NOW_MS, true)).toEqual({
    text: '00:01',
    urgency: COUNTDOWN_URGENCY.CRITICAL,
    isExpired: false,
  });
  expect(formatDeadlineCountdown(new Date(NOW_MS), NOW_MS, true)).toEqual({
    text: '00:00',
    urgency: COUNTDOWN_URGENCY.NORMAL,
    isExpired: true,
  });
  expect(formatDeadlineCountdown(new Date(NOW_MS - 10_000), NOW_MS, true)).toEqual({
    text: '00:00',
    urgency: COUNTDOWN_URGENCY.NORMAL,
    isExpired: true,
  });
  expect(formatDeadlineCountdown(new Date(NOW_MS + 30_000), NOW_MS, false)).toEqual({
    text: '00:30',
    urgency: COUNTDOWN_URGENCY.NORMAL,
    isExpired: false,
  });
});
