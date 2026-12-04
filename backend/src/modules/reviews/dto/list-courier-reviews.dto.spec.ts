import { encodeListCursor } from '@/common/utils/list-cursor';
import { REVIEWS_PAGE_SIZE_DEFAULT } from '../constants/reviews.constants';
import { listCourierReviewsSchema } from './list-courier-reviews.dto';

describe('listCourierReviewsSchema', () => {
  it('should default to cursor pagination sorted by newest reviews without rating filter', () => {
    const parsed = listCourierReviewsSchema.parse({});

    expect(parsed.pagination).toEqual({
      mode: 'cursor',
      limit: REVIEWS_PAGE_SIZE_DEFAULT,
      position: null,
    });
    expect(parsed.sort).toEqual({ key: 'createdAt', direction: 'desc' });
    expect(parsed.rating).toBeNull();
  });

  it('should accept an explicit limit, valid cursor, rating filter, and sorting', () => {
    const cursor = encodeListCursor({
      k: 'rating',
      d: 'asc',
      v: '5',
      id: 42,
    });

    const parsed = listCourierReviewsSchema.parse({
      limit: '10',
      cursor,
      rating: '5',
      sort: 'rating:asc',
    });

    expect(parsed.pagination).toEqual({
      mode: 'cursor',
      limit: 10,
      position: { value: '5', id: 42 },
    });
    expect(parsed.sort).toEqual({ key: 'rating', direction: 'asc' });
    expect(parsed.rating).toBe(5);
  });

  it('should allow sorting by createdAt asc and rating desc', () => {
    expect(listCourierReviewsSchema.parse({ sort: 'createdAt:asc' }).sort).toEqual({
      key: 'createdAt',
      direction: 'asc',
    });
    expect(listCourierReviewsSchema.parse({ sort: 'rating:desc' }).sort).toEqual({
      key: 'rating',
      direction: 'desc',
    });
  });

  it.each([
    { page: '1' },
    { until: '10' },
    { sort: 'orderId:desc' },
    { rating: '0' },
    { rating: '6' },
    { rating: '4.5' },
    { rating: 'abc' },
    { unknown: '1' },
    { cursor: 'invalid' },
    { limit: '0' },
    { limit: '101' },
  ])('should reject invalid query %j', (query) => {
    expect(listCourierReviewsSchema.safeParse(query).success).toBe(false);
  });
});
