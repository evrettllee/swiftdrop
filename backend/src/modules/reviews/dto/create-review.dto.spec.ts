import {
  REVIEW_FIELD_LENGTH,
  REVIEW_RATING_BOUNDS,
} from '@/common/constants/field-lengths.constants';
import { NUL_CHARACTER } from '@/common/constants/list.constants';
import { createReviewSchema } from './create-review.dto';

describe('createReviewSchema', () => {
  it('should accept integer ratings between 1 and 5 and normalize omitted comment to null', () => {
    for (let rating = REVIEW_RATING_BOUNDS.MIN; rating <= REVIEW_RATING_BOUNDS.MAX; rating += 1) {
      expect(createReviewSchema.parse({ rating })).toEqual({ rating, comment: null });
    }
  });

  it('should trim comment text and convert blank strings to null', () => {
    expect(createReviewSchema.parse({ rating: 5, comment: '  Быстрая доставка  ' })).toEqual({
      rating: 5,
      comment: 'Быстрая доставка',
    });
    expect(createReviewSchema.parse({ rating: 4, comment: '   ' })).toEqual({
      rating: 4,
      comment: null,
    });
    expect(createReviewSchema.parse({ rating: 3, comment: null })).toEqual({
      rating: 3,
      comment: null,
    });
  });

  it('should allow a trimmed comment of maximum length', () => {
    const exact = 'а'.repeat(REVIEW_FIELD_LENGTH.COMMENT);

    expect(createReviewSchema.parse({ rating: 5, comment: `  ${exact}  ` })).toEqual({
      rating: 5,
      comment: exact,
    });
  });

  it.each([0, 6, -1, 4.5, '5', null, undefined])('should reject invalid rating %p', (rating) => {
    expect(createReviewSchema.safeParse({ rating }).success).toBe(false);
  });

  it('should reject comments exceeding 500 characters or containing NUL bytes', () => {
    const tooLong = 'а'.repeat(REVIEW_FIELD_LENGTH.COMMENT + 1);

    expect(createReviewSchema.safeParse({ rating: 5, comment: tooLong }).success).toBe(false);
    expect(
      createReviewSchema.safeParse({ rating: 5, comment: `bad${NUL_CHARACTER}comment` }).success,
    ).toBe(false);
    expect(createReviewSchema.safeParse({ rating: 5, comment: 123 }).success).toBe(false);
  });

  it.each(['clientId', 'courierId', 'orderId', 'extra'])(
    'should reject unknown or protected field %s',
    (field) => {
      expect(createReviewSchema.safeParse({ rating: 5, [field]: 1 }).success).toBe(false);
    },
  );
});
