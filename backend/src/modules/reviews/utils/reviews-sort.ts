import { SORT_DIRECTION, SORT_VALUE_KIND } from '@/common/constants/list.constants';
import type { SortSpec } from '@/common/database/list-sort';
import { reviews } from '@/database/schema';
import { REVIEWS_SORT_KEY } from '../constants/reviews.constants';

type ReviewsSortKey = (typeof REVIEWS_SORT_KEY)[keyof typeof REVIEWS_SORT_KEY];

export const COURIER_REVIEWS_SORT: SortSpec<ReviewsSortKey> = {
  whitelist: {
    [REVIEWS_SORT_KEY.CREATED_AT]: {
      column: reviews.createdAt,
      kind: SORT_VALUE_KIND.TIMESTAMP,
    },
    [REVIEWS_SORT_KEY.RATING]: {
      column: reviews.rating,
      kind: SORT_VALUE_KIND.INTEGER,
    },
  },
  idColumn: reviews.reviewId,
  defaultSort: {
    key: REVIEWS_SORT_KEY.CREATED_AT,
    direction: SORT_DIRECTION.DESC,
  },
};
