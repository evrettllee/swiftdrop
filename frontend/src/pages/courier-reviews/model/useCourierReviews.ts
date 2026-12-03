import { useCallback, useEffect, useRef, useState } from 'react';
import { getApiErrorMessage, getCourierReviews, REVIEWS_PAGE_SIZE_DEFAULT } from '@/shared/api';
import { LIST_STATUS } from '@/shared/config';
import { useAuthStore } from '@/shared/session';
import { COURIER_REVIEWS_TEXTS } from '../config/texts';
import {
  EMPTY_SUMMARY,
  type ExtraPagesState,
  INITIAL_ANSWER,
  type InitialLoadState,
  type LoadMoreErrorState,
  mergeUniqueReviews,
  runLoadMorePage,
} from './reviews-state';

function useInitialReviews(requestKey: string, sessionEpoch: number): InitialLoadState {
  const [answer, setAnswer] = useState<InitialLoadState>(INITIAL_ANSWER);

  useEffect(() => {
    const controller = new AbortController();
    getCourierReviews({ limit: REVIEWS_PAGE_SIZE_DEFAULT }, controller.signal).then(
      (page) => {
        if (!controller.signal.aborted && useAuthStore.getState().sessionEpoch === sessionEpoch) {
          setAnswer({
            requestKey,
            status: LIST_STATUS.READY,
            items: page.items,
            summary: page.summary,
            nextCursor: page.nextCursor,
            errorMessage: null,
          });
        }
      },
      (error: unknown) => {
        if (!controller.signal.aborted && useAuthStore.getState().sessionEpoch === sessionEpoch) {
          setAnswer({
            requestKey,
            status: LIST_STATUS.ERROR,
            items: [],
            summary: EMPTY_SUMMARY,
            nextCursor: null,
            errorMessage: getApiErrorMessage(error, COURIER_REVIEWS_TEXTS.LOAD_ERROR_FALLBACK),
          });
        }
      },
    );
    return () => controller.abort();
  }, [requestKey, sessionEpoch]);

  return answer.requestKey === requestKey ? answer : INITIAL_ANSWER;
}

function useLoadMoreReviews(requestKey: string, sessionEpoch: number) {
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
      if (inFlightKeyRef.current === requestKey || cursor === null) {
        return;
      }
      setLoadingKey(requestKey);
      setErrorState(null);
      await runLoadMorePage({
        requestKey,
        sessionEpoch,
        cursor,
        activeKeyRef,
        inFlightKeyRef,
        abortRef,
        onSuccess: (page) =>
          setExtra((prev) => ({
            key: requestKey,
            items: mergeUniqueReviews(prev?.key === requestKey ? prev.items : [], page.items),
            summary: page.summary,
            nextCursor: page.nextCursor,
          })),
        onError: (message) => setErrorState({ key: requestKey, message }),
        onSettled: () => setLoadingKey((current) => (current === requestKey ? null : current)),
      });
    },
    [requestKey, sessionEpoch],
  );

  return {
    extra: extra?.key === requestKey ? extra : null,
    isLoadingMore: loadingKey === requestKey,
    loadMoreError: errorState?.key === requestKey ? errorState.message : null,
    clearLoadMoreError: useCallback(() => setErrorState(null), []),
    loadMore,
  };
}

export function useCourierReviews() {
  const sessionEpoch = useAuthStore((state) => state.sessionEpoch);
  const [reloadTick, setReloadTick] = useState(0);
  const requestKey = `${sessionEpoch}:${reloadTick}`;
  const initial = useInitialReviews(requestKey, sessionEpoch);
  const {
    extra,
    clearLoadMoreError,
    isLoadingMore,
    loadMoreError,
    loadMore: fetchPage,
  } = useLoadMoreReviews(requestKey, sessionEpoch);
  const nextCursor = extra === null ? initial.nextCursor : extra.nextCursor;
  const reload = useCallback(() => {
    clearLoadMoreError();
    setReloadTick((current) => current + 1);
  }, [clearLoadMoreError]);

  return {
    status: initial.status,
    items: extra === null ? initial.items : mergeUniqueReviews(initial.items, extra.items),
    summary: extra?.summary ?? initial.summary,
    nextCursor,
    errorMessage: initial.errorMessage,
    isLoadingMore,
    loadMoreError,
    reload,
    loadMore: useCallback(() => fetchPage(nextCursor), [fetchPage, nextCursor]),
  };
}
