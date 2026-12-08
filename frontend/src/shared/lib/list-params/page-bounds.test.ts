import { expect, test } from '@playwright/test';
import { normalizePageNumber, totalPagesOf } from './page-bounds';

test('should compute at least one page when total is zero or negative', () => {
  expect(totalPagesOf(0, 20)).toBe(1);
  expect(totalPagesOf(-5, 20)).toBe(1);
  expect(totalPagesOf(21, 20)).toBe(2);
  expect(totalPagesOf(100, 50)).toBe(2);
});

test('should clamp invalid and out-of-range page numbers to valid bounds', () => {
  expect(normalizePageNumber(0, 45, 20)).toBe(1);
  expect(normalizePageNumber(-2, 45, 20)).toBe(1);
  expect(normalizePageNumber(Number.NaN, 45, 20)).toBe(1);
  expect(normalizePageNumber(2.8, 45, 20)).toBe(2);
  expect(normalizePageNumber(9, 45, 20)).toBe(3);
  expect(normalizePageNumber(4, 0, 20)).toBe(1);
});
