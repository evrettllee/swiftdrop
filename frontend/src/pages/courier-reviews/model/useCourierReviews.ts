import { useCallback, useState } from 'react';
import { COURIER_REVIEWS_SORT, type CourierReviewsSort } from '@/shared/api';
import { LIST_COLLECTION } from '@/shared/config';
import { usePageSizePreference } from '@/shared/lib/list-params';
import { useAuthStore } from '@/shared/session';
import { mergeUniqueReviews } from './reviews-state';
import { useCourierReviewsMore } from './useCourierReviewsMore';
import { useInitialCourierReviews } from './useInitialCourierReviews';

export function useCourierReviews() {
  const sessionEpoch = useAuthStore((state) => state.sessionEpoch);
  const [reloadTick, setReloadTick] = useState(0);
  const [pageSize, setPageSize] = usePageSizePreference(LIST_COLLECTION.COURIER_REVIEWS);
  const [ratingFilter, setRatingFilter] = useState<number | null>(null);
  const [sort, setSort] = useState<CourierReviewsSort>(COURIER_REVIEWS_SORT.NEWEST);
  const requestKey = `${sessionEpoch}:${reloadTick}:${pageSize}:${ratingFilter ?? 'all'}:${sort}`;
  const initial = useInitialCourierReviews(requestKey, sessionEpoch, pageSize, ratingFilter, sort);
  const more = useCourierReviewsMore({
    requestKey,
    sessionEpoch,
    limit: pageSize,
    ratingFilter,
    sort,
  });
  const nextCursor = more.extra === null ? initial.nextCursor : more.extra.nextCursor;
  const clearLoadMoreError = more.clearLoadMoreError;
  const fetchNextPage = more.loadMore;

  return {
    status: initial.status,
    items:
      more.extra === null ? initial.items : mergeUniqueReviews(initial.items, more.extra.items),
    total: initial.total,
    pageSize,
    setPageSize,
    summary: more.extra?.summary ?? initial.summary,
    distribution: more.extra?.distribution ?? initial.distribution,
    nextCursor,
    errorMessage: initial.errorMessage,
    isLoadingMore: more.isLoadingMore,
    loadMoreError: more.loadMoreError,
    ratingFilter,
    sort,
    setRatingFilter,
    setSort,
    resetFilters: useCallback(() => {
      setRatingFilter(null);
      setSort(COURIER_REVIEWS_SORT.NEWEST);
    }, []),
    reload: useCallback(() => {
      clearLoadMoreError();
      setReloadTick((current) => current + 1);
    }, [clearLoadMoreError]),
    loadMore: useCallback(() => fetchNextPage(nextCursor), [fetchNextPage, nextCursor]),
  };
}
