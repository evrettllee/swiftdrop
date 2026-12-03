import { expect, test } from '@playwright/test';
import { ORDER_STATUS, REVIEW_COMMENT_MAX_LENGTH } from '@/shared/api';
import { ORDER_REVIEW_TEXTS } from '../config/review';
import {
  isOrderReviewEligible,
  normalizeReviewComment,
  validateOrderReviewInput,
} from './review-validation';

const EXISTING_REVIEW = {
  reviewId: 10,
  rating: 5,
  comment: 'Всё отлично',
  createdAt: new Date('2026-10-12T12:00:00.000Z'),
};

test('should allow review submission only for delivered orders without existing review', () => {
  expect(isOrderReviewEligible(ORDER_STATUS.DELIVERED, null)).toBe(true);
  expect(isOrderReviewEligible(ORDER_STATUS.DELIVERED, EXISTING_REVIEW)).toBe(false);
  expect(isOrderReviewEligible(ORDER_STATUS.IN_TRANSIT, null)).toBe(false);
  expect(isOrderReviewEligible(ORDER_STATUS.CANCELLED, null)).toBe(false);
  expect(isOrderReviewEligible(ORDER_STATUS.REJECTED, null)).toBe(false);
  expect(isOrderReviewEligible(ORDER_STATUS.PENDING, null)).toBe(false);
});

test('should normalize whitespace and treat empty comments as null', () => {
  expect(normalizeReviewComment('')).toBeNull();
  expect(normalizeReviewComment('   \n\t  ')).toBeNull();
  expect(normalizeReviewComment('  Быстрая доставка  ')).toBe('Быстрая доставка');
});

test('should validate star ratings between 1 and 5', () => {
  expect(validateOrderReviewInput(null, '')).toEqual({
    ok: false,
    ratingError: ORDER_REVIEW_TEXTS.RATING_REQUIRED,
    commentError: undefined,
  });
  expect(validateOrderReviewInput(0, '')).toEqual({
    ok: false,
    ratingError: ORDER_REVIEW_TEXTS.RATING_REQUIRED,
    commentError: undefined,
  });
  expect(validateOrderReviewInput(6, '')).toEqual({
    ok: false,
    ratingError: ORDER_REVIEW_TEXTS.RATING_REQUIRED,
    commentError: undefined,
  });
  expect(validateOrderReviewInput(4.5, '')).toEqual({
    ok: false,
    ratingError: ORDER_REVIEW_TEXTS.RATING_REQUIRED,
    commentError: undefined,
  });
  expect(validateOrderReviewInput(5, '   ')).toEqual({
    ok: true,
    payload: { rating: 5, comment: null },
  });
});

test('should enforce 500-character limit after trimming and reject NUL characters', () => {
  const maxAllowed = 'а'.repeat(REVIEW_COMMENT_MAX_LENGTH);
  expect(validateOrderReviewInput(4, `  ${maxAllowed}  `)).toEqual({
    ok: true,
    payload: { rating: 4, comment: maxAllowed },
  });

  const tooLong = 'б'.repeat(REVIEW_COMMENT_MAX_LENGTH + 1);
  expect(validateOrderReviewInput(4, tooLong)).toEqual({
    ok: false,
    ratingError: undefined,
    commentError: ORDER_REVIEW_TEXTS.COMMENT_TOO_LONG,
  });

  expect(validateOrderReviewInput(4, 'Плохо\0текст')).toEqual({
    ok: false,
    ratingError: undefined,
    commentError: ORDER_REVIEW_TEXTS.COMMENT_FORBIDDEN_CHARACTER,
  });
});
