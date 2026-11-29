import { z } from 'zod';
import { LIST_CURSOR_FIRST_PAGE } from '@/common/constants/list.constants';
import { resolveListQuery, unknownParameterError } from '@/common/schemas/list-query.schema';
import { listPaginationShape } from '@/common/schemas/pagination.schema';
import { REVIEWS_PAGE_SIZE_DEFAULT } from '../constants/reviews.constants';
import { COURIER_REVIEWS_SORT } from '../utils/reviews-sort';

const pagination = listPaginationShape(REVIEWS_PAGE_SIZE_DEFAULT);

export const listCourierReviewsSchema = z
  .strictObject(
    {
      limit: pagination.limit,
      cursor: pagination.cursor,
    },
    { error: unknownParameterError },
  )
  .transform((query, ctx) => {
    const list = resolveListQuery(
      { ...query, cursor: query.cursor ?? LIST_CURSOR_FIRST_PAGE },
      COURIER_REVIEWS_SORT,
      ctx,
    );

    return list ?? z.NEVER;
  });

export type ListCourierReviewsDto = z.infer<typeof listCourierReviewsSchema>;
