import {
  type CourierRatingDistribution,
  type CourierRatingSummary,
  type CourierReviewsPage,
  type CourierReviewsSort,
  getApiErrorMessage,
  getCourierReviews,
  type OrderReviewItem,
} from '@/shared/api';
import { LIST_STATUS, type ListPageSize, type ListStatus } from '@/shared/config';
import { useAuthStore } from '@/shared/session';
import { COURIER_REVIEWS_TEXTS } from '../config/texts';

export const EMPTY_SUMMARY: CourierRatingSummary = {
  ratingAverage: null,
  ratingCount: 0,
};

export const EMPTY_DISTRIBUTION: CourierRatingDistribution = {
  '5': 0,
  '4': 0,
  '3': 0,
  '2': 0,
  '1': 0,
};

export type InitialLoadState = {
  requestKey: string;
  status: ListStatus;
  items: OrderReviewItem[];
  total: number | null;
  summary: CourierRatingSummary;
  distribution: CourierRatingDistribution;
  nextCursor: string | null;
  errorMessage: string | null;
};

export type ExtraPagesState = {
  key: string;
  items: OrderReviewItem[];
  summary: CourierRatingSummary;
  distribution: CourierRatingDistribution;
  nextCursor: string | null;
};

export type LoadMoreErrorState = {
  key: string;
  message: string;
};

export const INITIAL_ANSWER: InitialLoadState = {
  requestKey: '',
  status: LIST_STATUS.LOADING,
  items: [],
  total: null,
  summary: EMPTY_SUMMARY,
  distribution: EMPTY_DISTRIBUTION,
  nextCursor: null,
  errorMessage: null,
};

export function mergeUniqueReviews(
  existing: readonly OrderReviewItem[],
  incoming: readonly OrderReviewItem[],
): OrderReviewItem[] {
  const seen = new Set(existing.map((item) => item.reviewId));
  const additions = incoming.filter((item) => !seen.has(item.reviewId));

  return [...existing, ...additions];
}

export async function runLoadMorePage(options: {
  requestKey: string;
  sessionEpoch: number;
  limit: ListPageSize;
  cursor: string;
  rating: number | null;
  sort: CourierReviewsSort;
  activeKeyRef: { current: string };
  inFlightKeyRef: { current: string | null };
  abortRef: { current: AbortController | null };
  onSuccess: (page: CourierReviewsPage) => void;
  onError: (message: string) => void;
  onSettled: () => void;
}): Promise<void> {
  const controller = new AbortController();
  options.abortRef.current = controller;
  options.inFlightKeyRef.current = options.requestKey;
  const isCurrent = () =>
    !controller.signal.aborted &&
    options.activeKeyRef.current === options.requestKey &&
    useAuthStore.getState().sessionEpoch === options.sessionEpoch;
  try {
    const page = await getCourierReviews(
      {
        limit: options.limit,
        cursor: options.cursor,
        rating: options.rating,
        sort: options.sort,
      },
      controller.signal,
    );
    if (isCurrent()) {
      options.onSuccess(page);
    }
  } catch (error) {
    if (isCurrent()) {
      options.onError(getApiErrorMessage(error, COURIER_REVIEWS_TEXTS.LOAD_MORE_ERROR));
    }
  } finally {
    if (options.inFlightKeyRef.current === options.requestKey) {
      options.inFlightKeyRef.current = null;
    }
    if (options.abortRef.current === controller) {
      options.abortRef.current = null;
    }
    if (options.activeKeyRef.current === options.requestKey) {
      options.onSettled();
    }
  }
}
