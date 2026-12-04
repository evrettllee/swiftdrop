import { expect, test } from '@playwright/test';
import { courierReviewsPageSchema, orderReviewItemSchema } from './review';

test('should parse courier reviews page summary, distribution, and reviews with optional comments', () => {
  const parsed = courierReviewsPageSchema.parse({
    items: [
      {
        reviewId: 12,
        orderId: 48213,
        rating: 5,
        comment: 'Очень быстрая доставка',
        createdAt: '2026-10-12T12:04:00.000Z',
      },
      {
        reviewId: 11,
        orderId: 48112,
        rating: 4,
        comment: null,
        createdAt: '2026-10-09T10:00:00.000Z',
      },
    ],
    nextCursor: 'cursor-1',
    summary: { ratingAverage: 4.5, ratingCount: 2 },
    distribution: { '5': 1, '4': 1, '3': 0, '2': 0, '1': 0 },
  });

  expect(parsed.summary).toEqual({ ratingAverage: 4.5, ratingCount: 2 });
  expect(parsed.distribution).toEqual({ '5': 1, '4': 1, '3': 0, '2': 0, '1': 0 });
  expect(parsed.items).toHaveLength(2);
  expect(parsed.items[0].createdAt).toBeInstanceOf(Date);
  expect(parsed.items[1].comment).toBeNull();
  expect(parsed.nextCursor).toBe('cursor-1');
});

test('should parse empty courier reviews page with null average, zero count, and zero distribution', () => {
  const parsed = courierReviewsPageSchema.parse({
    items: [],
    nextCursor: null,
    summary: { ratingAverage: null, ratingCount: 0 },
    distribution: { '5': 0, '4': 0, '3': 0, '2': 0, '1': 0 },
  });

  expect(parsed.items).toEqual([]);
  expect(parsed.summary).toEqual({ ratingAverage: null, ratingCount: 0 });
  expect(parsed.distribution).toEqual({ '5': 0, '4': 0, '3': 0, '2': 0, '1': 0 });
});

test('should reject review rating outside 1..5 bounds', () => {
  expect(() =>
    orderReviewItemSchema.parse({
      reviewId: 1,
      orderId: 2,
      rating: 0,
      comment: null,
      createdAt: '2026-10-09T10:00:00.000Z',
    }),
  ).toThrow();
});
