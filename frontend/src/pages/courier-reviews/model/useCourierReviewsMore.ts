import { useCallback, useEffect, useRef, useState } from 'react';
import type { CourierReviewsPage, CourierReviewsSort } from '@/shared/api';
import type { ListPageSize } from '@/shared/config';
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

function useAbortOnKeyChange(
  requestKey: string,
  activeKeyRef: React.MutableRefObject<string>,
  inFlightKeyRef: React.MutableRefObject<string | null>,
  abortRef: React.MutableRefObject<AbortController | null>,
): void {
  useEffect(() => {
    activeKeyRef.current = requestKey;
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
      inFlightKeyRef.current = null;
    };
  }, [requestKey, activeKeyRef, inFlightKeyRef, abortRef]);
}

export function useCourierReviewsMore(options: {
  requestKey: string;
  sessionEpoch: number;
  limit: ListPageSize;
  ratingFilter: number | null;
  sort: CourierReviewsSort;
}) {
  const { requestKey, sessionEpoch, limit, ratingFilter, sort } = options;
  const [extra, setExtra] = useState<ExtraPagesState | null>(null);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<LoadMoreErrorState | null>(null);
  const activeKeyRef = useRef(requestKey);
  const inFlightKeyRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  useAbortOnKeyChange(requestKey, activeKeyRef, inFlightKeyRef, abortRef);
  const loadMore = useCallback(
    async (cursor: string | null) => {
      if (inFlightKeyRef.current === requestKey || cursor === null) return;
      setLoadingKey(requestKey);
      setErrorState(null);
      await runLoadMorePage({
        requestKey,
        sessionEpoch,
        limit,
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
    [requestKey, sessionEpoch, limit, ratingFilter, sort],
  );
  const clearLoadMoreError = useCallback(() => setErrorState(null), []);
  return {
    extra: extra?.key === requestKey ? extra : null,
    isLoadingMore: loadingKey === requestKey,
    loadMoreError: errorState?.key === requestKey ? errorState.message : null,
    clearLoadMoreError,
    loadMore,
  };
}
