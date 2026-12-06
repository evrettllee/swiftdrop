import { useEffect, useState } from 'react';
import { type CourierReviewsSort, getApiErrorMessage, getCourierReviews } from '@/shared/api';
import { LIST_STATUS, type ListPageSize } from '@/shared/config';
import { useAuthStore } from '@/shared/session';
import { COURIER_REVIEWS_TEXTS } from '../config/texts';
import {
  EMPTY_DISTRIBUTION,
  EMPTY_SUMMARY,
  INITIAL_ANSWER,
  type InitialLoadState,
} from './reviews-state';

export function useInitialCourierReviews(
  requestKey: string,
  sessionEpoch: number,
  limit: ListPageSize,
  rating: number | null,
  sort: CourierReviewsSort,
): InitialLoadState {
  const [answer, setAnswer] = useState<InitialLoadState>(INITIAL_ANSWER);

  useEffect(() => {
    const controller = new AbortController();
    getCourierReviews({ limit, rating, sort }, controller.signal).then(
      (page) => {
        if (!controller.signal.aborted && useAuthStore.getState().sessionEpoch === sessionEpoch) {
          setAnswer({
            requestKey,
            status: LIST_STATUS.READY,
            items: page.items,
            total: page.total ?? null,
            summary: page.summary,
            distribution: page.distribution,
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
            total: null,
            summary: EMPTY_SUMMARY,
            distribution: EMPTY_DISTRIBUTION,
            nextCursor: null,
            errorMessage: getApiErrorMessage(error, COURIER_REVIEWS_TEXTS.LOAD_ERROR_FALLBACK),
          });
        }
      },
    );
    return () => controller.abort();
  }, [requestKey, sessionEpoch, limit, rating, sort]);

  return answer.requestKey === requestKey ? answer : INITIAL_ANSWER;
}
