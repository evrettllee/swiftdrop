import { expect, test } from '@playwright/test';
import { formatRating } from '@/shared/lib/format';
import {
  formatBasedOnReviewCount,
  formatCourierRatingLabel,
  formatReviewCount,
  hasCourierRating,
} from './courier-rating';

test('should treat zero count or null average as empty rating state', () => {
  expect(hasCourierRating(null, 0)).toBe(false);
  expect(hasCourierRating(0, 0)).toBe(false);
  expect(hasCourierRating(null, 3)).toBe(false);
  expect(hasCourierRating(4.9, 1)).toBe(true);
});

test('should format average rating to one decimal place and pluralize Russian review counts', () => {
  expect(formatRating(5)).toBe('5,0');
  expect(formatRating(4.86)).toBe('4,9');
  expect(formatReviewCount(1)).toBe('1 отзыв');
  expect(formatReviewCount(2)).toBe('2 отзыва');
  expect(formatReviewCount(5)).toBe('5 отзывов');
  expect(formatReviewCount(11)).toBe('11 отзывов');
  expect(formatReviewCount(12)).toBe('12 отзывов');
  expect(formatReviewCount(21)).toBe('21 отзыв');
  expect(formatReviewCount(22)).toBe('22 отзыва');
  expect(formatReviewCount(25)).toBe('25 отзывов');
  expect(formatBasedOnReviewCount(1)).toBe('1 отзыва');
  expect(formatBasedOnReviewCount(2)).toBe('2 отзывов');
  expect(formatBasedOnReviewCount(5)).toBe('5 отзывов');
  expect(formatBasedOnReviewCount(11)).toBe('11 отзывов');
  expect(formatBasedOnReviewCount(12)).toBe('12 отзывов');
  expect(formatBasedOnReviewCount(21)).toBe('21 отзыва');
  expect(formatBasedOnReviewCount(22)).toBe('22 отзывов');
  expect(formatBasedOnReviewCount(25)).toBe('25 отзывов');
  expect(formatCourierRatingLabel(4.9, 12)).toBe('Рейтинг 4,9 из 5, 12 отзывов');
});
