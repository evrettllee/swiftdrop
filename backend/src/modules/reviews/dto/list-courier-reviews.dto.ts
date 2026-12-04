import { z } from 'zod';
import { REVIEW_RATING_BOUNDS } from '@/common/constants/field-lengths.constants';
import { LIST_CURSOR_FIRST_PAGE } from '@/common/constants/list.constants';
import {
  listSortParamSchema,
  resolveListQuery,
  unknownParameterError,
} from '@/common/schemas/list-query.schema';
import { listPaginationShape } from '@/common/schemas/pagination.schema';
import {
  REVIEWS_PAGE_SIZE_DEFAULT,
  REVIEWS_VALIDATION_MESSAGES,
} from '../constants/reviews.constants';
import { COURIER_REVIEWS_SORT } from '../utils/reviews-sort';

const pagination = listPaginationShape(REVIEWS_PAGE_SIZE_DEFAULT);
const RATING_PARAM_PATTERN = new RegExp(
  `^[${REVIEW_RATING_BOUNDS.MIN}-${REVIEW_RATING_BOUNDS.MAX}]$`,
);

const ratingFilterSchema = z
  .string({ error: REVIEWS_VALIDATION_MESSAGES.RATING_FILTER_INVALID })
  .refine((value) => RATING_PARAM_PATTERN.test(value), {
    error: REVIEWS_VALIDATION_MESSAGES.RATING_FILTER_INVALID,
  })
  .transform(Number);

export const listCourierReviewsSchema = z
  .strictObject(
    {
      limit: pagination.limit,
      cursor: pagination.cursor,
      sort: listSortParamSchema,
      rating: ratingFilterSchema.optional(),
    },
    { error: unknownParameterError },
  )
  .transform((query, ctx) => {
    const list = resolveListQuery(
      {
        limit: query.limit,
        cursor: query.cursor ?? LIST_CURSOR_FIRST_PAGE,
        sort: query.sort,
      },
      COURIER_REVIEWS_SORT,
      ctx,
    );

    return list ? { ...list, rating: query.rating ?? null } : z.NEVER;
  });

export type ListCourierReviewsDto = z.infer<typeof listCourierReviewsSchema>;
