import { useEffect, useState } from 'react';
import { hasCourierRating } from '@/entities/courier';
import {
  type CourierReviewsPage,
  type CourierReviewsSort,
  getApiErrorMessage,
  getCourierReviews,
} from '@/shared/api';
import { LIST_STATUS, type ListPageSize } from '@/shared/config';
import { useAuthStore } from '@/shared/session';
import { COURIER_REVIEWS_TEXTS } from '../config/texts';
import {
  EMPTY_DISTRIBUTION,
  EMPTY_SUMMARY,
  INITIAL_ANSWER,
  type InitialLoadState,
} from './reviews-state';

export type CourierReviewsInitialResult = InitialLoadState & {
  isReloading: boolean;
};

type SettledSnapshot = {
  sessionEpoch: number;
  state: InitialLoadState;
};

function buildReadyState(requestKey: string, page: CourierReviewsPage): InitialLoadState {
  return {
    requestKey,
    status: LIST_STATUS.READY,
    items: page.items,
    total: page.total ?? null,
    summary: page.summary,
    distribution: page.distribution,
    nextCursor: page.nextCursor,
    errorMessage: null,
  };
}

function buildErrorState(requestKey: string, error: unknown): InitialLoadState {
  return {
    requestKey,
    status: LIST_STATUS.ERROR,
    items: [],
    total: null,
    summary: EMPTY_SUMMARY,
    distribution: EMPTY_DISTRIBUTION,
    nextCursor: null,
    errorMessage: getApiErrorMessage(error, COURIER_REVIEWS_TEXTS.LOAD_ERROR_FALLBACK),
  };
}

export function useInitialCourierReviews(
  requestKey: string,
  sessionEpoch: number,
  limit: ListPageSize,
  rating: number | null,
  sort: CourierReviewsSort,
): CourierReviewsInitialResult {
  const [answer, setAnswer] = useState<InitialLoadState>(INITIAL_ANSWER);
  const [settled, setSettled] = useState<SettledSnapshot | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getCourierReviews({ limit, rating, sort }, controller.signal).then(
      (page) => {
        if (!controller.signal.aborted && useAuthStore.getState().sessionEpoch === sessionEpoch) {
          const next = buildReadyState(requestKey, page);
          setAnswer(next);
          if (hasCourierRating(page.summary.ratingAverage, page.summary.ratingCount)) {
            setSettled({ sessionEpoch, state: next });
          }
        }
      },
      (error: unknown) => {
        if (!controller.signal.aborted && useAuthStore.getState().sessionEpoch === sessionEpoch) {
          setAnswer(buildErrorState(requestKey, error));
        }
      },
    );
    return () => controller.abort();
  }, [requestKey, sessionEpoch, limit, rating, sort]);

  if (answer.requestKey === requestKey) {
    return { ...answer, isReloading: false };
  }

  if (settled !== null && settled.sessionEpoch === sessionEpoch) {
    return { ...settled.state, status: LIST_STATUS.LOADING, isReloading: true };
  }

  return { ...INITIAL_ANSWER, isReloading: false };
}
