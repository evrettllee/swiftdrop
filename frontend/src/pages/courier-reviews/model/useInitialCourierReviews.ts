import { useEffect, useState } from 'react';
import {
  type CourierReviewsSort,
  getApiErrorMessage,
  getCourierReviews,
  REVIEWS_PAGE_SIZE_DEFAULT,
} from '@/shared/api';
import { LIST_STATUS } from '@/shared/config';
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
  rating: number | null,
  sort: CourierReviewsSort,
): InitialLoadState {
  const [answer, setAnswer] = useState<InitialLoadState>(INITIAL_ANSWER);

  useEffect(() => {
    const controller = new AbortController();
    getCourierReviews({ limit: REVIEWS_PAGE_SIZE_DEFAULT, rating, sort }, controller.signal).then(
      (page) => {
        if (!controller.signal.aborted && useAuthStore.getState().sessionEpoch === sessionEpoch) {
          setAnswer({
            requestKey,
            status: LIST_STATUS.READY,
            items: page.items,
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
            summary: EMPTY_SUMMARY,
            distribution: EMPTY_DISTRIBUTION,
            nextCursor: null,
            errorMessage: getApiErrorMessage(error, COURIER_REVIEWS_TEXTS.LOAD_ERROR_FALLBACK),
          });
        }
      },
    );
    return () => controller.abort();
  }, [requestKey, sessionEpoch, rating, sort]);

  return answer.requestKey === requestKey ? answer : INITIAL_ANSWER;
}
