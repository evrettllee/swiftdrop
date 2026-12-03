import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ApiError,
  getApiErrorMessage,
  HTTP_STATUS,
  ORDER_STATUS,
  type OrderReviewSummary,
  type OrderStatus,
  submitOrderReview,
  type SubmitOrderReviewPayload,
} from '@/shared/api';
import { useAuthStore } from '@/shared/session';
import { ORDER_REVIEW_TEXTS } from '../config/review';
import { validateOrderReviewInput } from '../lib/review-validation';
import { useReviewDraft } from './useReviewDraft';

type SubmittedState = { contextKey: string; review: OrderReviewSummary };
type SubmitResult =
  { ok: true; review: OrderReviewSummary } | { ok: false; message: string; isConflict: boolean };
type UseOrderReviewOptions = {
  orderId: number;
  status: OrderStatus;
  initialReview: OrderReviewSummary | null;
  onSubmitted: (created: OrderReviewSummary) => void;
  onRefresh: () => void;
};

async function sendReview(
  orderId: number,
  payload: SubmitOrderReviewPayload,
): Promise<SubmitResult> {
  try {
    return { ok: true, review: await submitOrderReview(orderId, payload) };
  } catch (error) {
    return {
      ok: false,
      message: getApiErrorMessage(error, ORDER_REVIEW_TEXTS.SUBMIT_FAILED),
      isConflict: error instanceof ApiError && error.status === HTTP_STATUS.CONFLICT,
    };
  }
}

async function performSubmit(options: {
  orderId: number;
  contextKey: string;
  sessionEpoch: number;
  payload: SubmitOrderReviewPayload;
  inFlightKeyRef: { current: string | null };
  activeContextRef: { current: string };
  setSubmittingKey: (updater: (current: string | null) => string | null) => void;
  setSubmitted: (next: SubmittedState) => void;
  onSubmitted: (created: OrderReviewSummary) => void;
  setSubmitError: (message: string | null) => void;
  onRefresh: () => void;
}): Promise<void> {
  options.inFlightKeyRef.current = options.contextKey;
  const result = await sendReview(options.orderId, options.payload);
  if (options.inFlightKeyRef.current === options.contextKey) {
    options.inFlightKeyRef.current = null;
  }
  const isCurrentSession = useAuthStore.getState().sessionEpoch === options.sessionEpoch;
  if (options.activeContextRef.current !== options.contextKey || !isCurrentSession) {
    return;
  }
  options.setSubmittingKey((current) => (current === options.contextKey ? null : current));
  if (result.ok) {
    options.setSubmitted({ contextKey: options.contextKey, review: result.review });
    options.onSubmitted(result.review);
    return;
  }
  options.setSubmitError(result.message);
  if (result.isConflict) {
    options.onRefresh();
  }
}

export function useOrderReview(options: UseOrderReviewOptions) {
  const { orderId, status, initialReview, onSubmitted, onRefresh } = options;
  const sessionEpoch = useAuthStore((state) => state.sessionEpoch);
  const contextKey = `${sessionEpoch}:${orderId}`;
  const draft = useReviewDraft(contextKey);
  const [submittingKey, setSubmittingKey] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<SubmittedState | null>(null);
  const activeContextRef = useRef(contextKey);
  const inFlightKeyRef = useRef<string | null>(null);

  useEffect(() => {
    activeContextRef.current = contextKey;
  }, [contextKey]);

  const review = initialReview ?? (submitted?.contextKey === contextKey ? submitted.review : null);

  const submit = useCallback(async () => {
    const canSubmit = status === ORDER_STATUS.DELIVERED && review === null;
    if (inFlightKeyRef.current === contextKey || !canSubmit) {
      return;
    }
    const validation = validateOrderReviewInput(draft.rating, draft.comment);
    if (!validation.ok) {
      draft.setValidationErrors(validation.ratingError, validation.commentError);
      return;
    }
    setSubmittingKey(contextKey);
    draft.clearErrors();
    await performSubmit({
      orderId,
      contextKey,
      sessionEpoch,
      payload: validation.payload,
      inFlightKeyRef,
      activeContextRef,
      setSubmittingKey,
      setSubmitted,
      onSubmitted,
      setSubmitError: draft.setSubmitError,
      onRefresh,
    });
  }, [contextKey, sessionEpoch, orderId, status, review, draft, onSubmitted, onRefresh]);

  return {
    review,
    ...draft,
    isSubmitting: submittingKey === contextKey,
    isJustSubmitted: submitted?.contextKey === contextKey,
    submit,
  };
}
