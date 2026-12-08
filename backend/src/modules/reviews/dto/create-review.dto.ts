import { z } from 'zod';
import {
  REVIEW_FIELD_LENGTH,
  REVIEW_RATING_BOUNDS,
} from '@/common/constants/field-lengths.constants';
import { NUL_CHARACTER } from '@/common/constants/list.constants';
import { unknownParameterError } from '@/common/schemas/list-query.schema';
import { REVIEWS_VALIDATION_MESSAGES } from '../constants/reviews.constants';

const ratingSchema = z
  .number({ error: REVIEWS_VALIDATION_MESSAGES.RATING_INVALID })
  .int({ error: REVIEWS_VALIDATION_MESSAGES.RATING_INVALID })
  .min(REVIEW_RATING_BOUNDS.MIN, { error: REVIEWS_VALIDATION_MESSAGES.RATING_INVALID })
  .max(REVIEW_RATING_BOUNDS.MAX, { error: REVIEWS_VALIDATION_MESSAGES.RATING_INVALID });

const commentSchema = z
  .union([
    z
      .string({ error: REVIEWS_VALIDATION_MESSAGES.COMMENT_INVALID })
      .refine((value) => !value.includes(NUL_CHARACTER), {
        error: REVIEWS_VALIDATION_MESSAGES.COMMENT_FORBIDDEN_CHARACTER,
      })
      .transform((value) => value.trim())
      .refine((value) => value.length <= REVIEW_FIELD_LENGTH.COMMENT, {
        error: REVIEWS_VALIDATION_MESSAGES.COMMENT_TOO_LONG,
      })
      .transform((value) => (value.length > 0 ? value : null)),
    z.null(),
  ])
  .optional()
  .transform((value) => value ?? null);

export const createReviewSchema = z.strictObject(
  {
    rating: ratingSchema,
    comment: commentSchema,
  },
  { error: unknownParameterError },
);

export type CreateReviewDto = z.infer<typeof createReviewSchema>;
