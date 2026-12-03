import { expect, test } from '@playwright/test';
import { formatNotificationTime } from './relative-time';

const NOW = new Date(2026, 11, 3, 18, 30, 0);

test('should format timestamps under one minute as just now', () => {
  expect(formatNotificationTime(new Date(2026, 11, 3, 18, 29, 30), NOW)).toBe('Только что');
  expect(formatNotificationTime(new Date(2026, 11, 3, 18, 31, 0), NOW)).toBe('Только что');
});

test('should format minutes and same-day hours ago cleanly', () => {
  expect(formatNotificationTime(new Date(2026, 11, 3, 18, 16, 0), NOW)).toBe('14 мин назад');
  expect(formatNotificationTime(new Date(2026, 11, 3, 16, 20, 0), NOW)).toBe('2 ч назад');
});

test('should format yesterday and older timestamps reliably', () => {
  expect(formatNotificationTime(new Date(2026, 11, 2, 18, 10, 0), NOW)).toBe('Вчера, 18:10');
  expect(formatNotificationTime(new Date(2026, 10, 29, 9, 15, 0), NOW)).toBe('29 ноя, 09:15');
});
