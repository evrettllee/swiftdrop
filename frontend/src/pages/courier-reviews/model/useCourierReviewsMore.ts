import { useCallback, useEffect, useRef, useState } from 'react';
import type { CourierReviewsPage, CourierReviewsSort } from '@/shared/api';
import {
  type ExtraPagesState,
  type LoadMoreErrorState,
  mergeUniqueReviews,
  runLoadMorePage,
} from './reviews-state';

function mergeExtraPage(
  prev: ExtraPagesState | null,
  requestKey: string,
  page: CourierReviewsPage,
): ExtraPagesState {
  return {
    key: requestKey,
    items: mergeUniqueReviews(prev?.key === requestKey ? prev.items : [], page.items),
    summary: page.summary,
    distribution: page.distribution,
    nextCursor: page.nextCursor,
  };
}

export function useCourierReviewsMore(options: {
  requestKey: string;
  sessionEpoch: number;
  ratingFilter: number | null;
  sort: CourierReviewsSort;
}) {
  const { requestKey, sessionEpoch, ratingFilter, sort } = options;
  const [extra, setExtra] = useState<ExtraPagesState | null>(null);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<LoadMoreErrorState | null>(null);
  const activeKeyRef = useRef(requestKey);
  const inFlightKeyRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    activeKeyRef.current = requestKey;
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
      inFlightKeyRef.current = null;
    };
  }, [requestKey]);

  const loadMore = useCallback(
    async (cursor: string | null) => {
      if (inFlightKeyRef.current === requestKey || cursor === null) return;
      setLoadingKey(requestKey);
      setErrorState(null);
      await runLoadMorePage({
        requestKey,
        sessionEpoch,
        cursor,
        rating: ratingFilter,
        sort,
        activeKeyRef,
        inFlightKeyRef,
        abortRef,
        onSuccess: (page) => setExtra((prev) => mergeExtraPage(prev, requestKey, page)),
        onError: (message) => setErrorState({ key: requestKey, message }),
        onSettled: () => setLoadingKey((current) => (current === requestKey ? null : current)),
      });
    },
    [requestKey, sessionEpoch, ratingFilter, sort],
  );

  return {
    extra: extra?.key === requestKey ? extra : null,
    isLoadingMore: loadingKey === requestKey,
    loadMoreError: errorState?.key === requestKey ? errorState.message : null,
    clearLoadMoreError: useCallback(() => setErrorState(null), []),
    loadMore,
  };
}
