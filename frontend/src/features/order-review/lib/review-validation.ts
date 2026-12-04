import {
  ORDER_STATUS,
  type OrderReviewSummary,
  type OrderStatus,
  REVIEW_COMMENT_MAX_LENGTH,
  REVIEW_EDIT_WINDOW_HOURS,
  REVIEW_RATING_BOUNDS,
  type SubmitOrderReviewPayload,
} from '@/shared/api';
import { MS_PER_HOUR } from '@/shared/config';
import { countCharacters } from '@/shared/lib/format';
import { ORDER_REVIEW_TEXTS } from '../config/texts';

const NUL_CHARACTER = '\0';
const REVIEW_EDIT_WINDOW_MS = REVIEW_EDIT_WINDOW_HOURS * MS_PER_HOUR;

export type ReviewValidationResult =
  | { ok: true; payload: SubmitOrderReviewPayload }
  | { ok: false; ratingError?: string; commentError?: string };

export function isOrderReviewEligible(
  status: OrderStatus,
  review: OrderReviewSummary | null,
): boolean {
  return status === ORDER_STATUS.DELIVERED && review === null;
}

export function isWithinReviewWindow(createdAt: Date, now: Date = new Date()): boolean {
  return now.getTime() - createdAt.getTime() <= REVIEW_EDIT_WINDOW_MS;
}

export function normalizeReviewComment(rawComment: string): string | null {
  const trimmed = rawComment.trim();

  return trimmed.length > 0 ? trimmed : null;
}

export function validateOrderReviewInput(
  rating: number | null,
  rawComment: string,
): ReviewValidationResult {
  const isValidRating =
    rating !== null &&
    Number.isInteger(rating) &&
    rating >= REVIEW_RATING_BOUNDS.MIN &&
    rating <= REVIEW_RATING_BOUNDS.MAX;
  const ratingError = isValidRating ? undefined : ORDER_REVIEW_TEXTS.RATING_REQUIRED;

  let commentError: string | undefined;
  if (rawComment.includes(NUL_CHARACTER)) {
    commentError = ORDER_REVIEW_TEXTS.COMMENT_FORBIDDEN_CHARACTER;
  } else if (countCharacters(rawComment) > REVIEW_COMMENT_MAX_LENGTH) {
    commentError = ORDER_REVIEW_TEXTS.COMMENT_TOO_LONG;
  }

  if (ratingError !== undefined || commentError !== undefined) {
    return { ok: false, ratingError, commentError };
  }

  return {
    ok: true,
    payload: {
      rating: rating as number,
      comment: normalizeReviewComment(rawComment),
    },
  };
}
