import { encodeListCursor } from '@/common/utils/list-cursor';
import { REVIEWS_PAGE_SIZE_DEFAULT } from '../constants/reviews.constants';
import { listCourierReviewsSchema } from './list-courier-reviews.dto';

describe('listCourierReviewsSchema', () => {
  it('should default to cursor pagination sorted by newest reviews', () => {
    const parsed = listCourierReviewsSchema.parse({});

    expect(parsed.pagination).toEqual({
      mode: 'cursor',
      limit: REVIEWS_PAGE_SIZE_DEFAULT,
      position: null,
    });
    expect(parsed.sort).toEqual({ key: 'createdAt', direction: 'desc' });
  });

  it('should accept an explicit limit and valid cursor', () => {
    const cursor = encodeListCursor({
      k: 'createdAt',
      d: 'desc',
      v: '1700000000000000',
      id: 42,
    });

    const parsed = listCourierReviewsSchema.parse({ limit: '10', cursor });

    expect(parsed.pagination).toEqual({
      mode: 'cursor',
      limit: 10,
      position: { value: '1700000000000000', id: 42 },
    });
  });

  it.each([
    { page: '1' },
    { until: '10' },
    { sort: 'createdAt:asc' },
    { unknown: '1' },
    { cursor: 'invalid' },
    { limit: '0' },
    { limit: '101' },
  ])('should reject invalid query %j', (query) => {
    expect(listCourierReviewsSchema.safeParse(query).success).toBe(false);
  });
});
