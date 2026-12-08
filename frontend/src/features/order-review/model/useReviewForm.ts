import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ApiError,
  getApiErrorMessage,
  HTTP_STATUS,
  type OrderReviewItem,
  type OrderReviewSummary,
  submitOrderReview,
  type SubmitOrderReviewPayload,
  updateOrderReview,
} from '@/shared/api';
import { useAuthStore } from '@/shared/session';
import { ORDER_REVIEW_TEXTS } from '../config/texts';
import { validateOrderReviewInput } from '../lib/review-validation';
import { useReviewDraft } from './useReviewDraft';

type SubmitResult =
  { ok: true; review: OrderReviewItem } | { ok: false; message: string; isConflict: boolean };

type UseReviewFormOptions = {
  orderId: number;
  initialReview?: OrderReviewSummary | null;
  enabled?: boolean;
  onSuccess: (saved: OrderReviewItem) => void;
  onConflict?: () => void;
};

async function sendMutation(
  orderId: number,
  isEdit: boolean,
  payload: SubmitOrderReviewPayload,
): Promise<SubmitResult> {
  try {
    const review = isEdit
      ? await updateOrderReview(orderId, payload)
      : await submitOrderReview(orderId, payload);
    return { ok: true, review };
  } catch (error) {
    const fallback = isEdit ? ORDER_REVIEW_TEXTS.UPDATE_FAILED : ORDER_REVIEW_TEXTS.SUBMIT_FAILED;
    return {
      ok: false,
      message: getApiErrorMessage(error, fallback),
      isConflict: error instanceof ApiError && error.status === HTTP_STATUS.CONFLICT,
    };
  }
}

function useReviewSubmitRunner(contextKey: string, sessionEpoch: number) {
  const [submittingKey, setSubmittingKey] = useState<string | null>(null);
  const activeContextRef = useRef(contextKey);
  const inFlightKeyRef = useRef<string | null>(null);

  useEffect(() => {
    activeContextRef.current = contextKey;
  }, [contextKey]);

  const run = useCallback(
    async (
      orderId: number,
      isEdit: boolean,
      payload: SubmitOrderReviewPayload,
      callbacks: {
        setSubmitError: (message: string | null) => void;
        onSuccess: (saved: OrderReviewItem) => void;
        onConflict?: () => void;
      },
    ) => {
      inFlightKeyRef.current = contextKey;
      setSubmittingKey(contextKey);
      const result = await sendMutation(orderId, isEdit, payload);
      if (inFlightKeyRef.current === contextKey) inFlightKeyRef.current = null;
      if (
        activeContextRef.current !== contextKey ||
        useAuthStore.getState().sessionEpoch !== sessionEpoch
      ) {
        return;
      }
      setSubmittingKey((current) => (current === contextKey ? null : current));
      if (result.ok) {
        callbacks.onSuccess(result.review);
        return;
      }
      callbacks.setSubmitError(result.message);
      if (result.isConflict) callbacks.onConflict?.();
    },
    [contextKey, sessionEpoch],
  );

  return { isSubmitting: submittingKey === contextKey, inFlightKeyRef, run };
}

export function useReviewForm({
  orderId,
  initialReview = null,
  enabled = true,
  onSuccess,
  onConflict,
}: UseReviewFormOptions) {
  const sessionEpoch = useAuthStore((state) => state.sessionEpoch);
  const isEdit = initialReview !== null;
  const contextKey = `${sessionEpoch}:${orderId}:${isEdit ? 'edit' : 'create'}:${initialReview?.reviewId ?? 0}`;
  const initialValues = useMemo(
    () => ({ rating: initialReview?.rating ?? null, comment: initialReview?.comment ?? '' }),
    [initialReview?.rating, initialReview?.comment],
  );
  const draft = useReviewDraft(contextKey, initialValues);
  const runner = useReviewSubmitRunner(contextKey, sessionEpoch);

  const submit = useCallback(async () => {
    if (!enabled || runner.inFlightKeyRef.current === contextKey) return;
    const validation = validateOrderReviewInput(draft.rating, draft.comment);
    if (!validation.ok) {
      draft.setValidationErrors(validation.ratingError, validation.commentError);
      return;
    }
    draft.clearErrors();
    await runner.run(orderId, isEdit, validation.payload, {
      setSubmitError: draft.setSubmitError,
      onSuccess,
      onConflict,
    });
  }, [enabled, contextKey, draft, runner, orderId, isEdit, onSuccess, onConflict]);

  return {
    isEdit,
    rating: draft.rating,
    comment: draft.comment,
    ratingError: draft.ratingError,
    commentError: draft.commentError,
    submitError: draft.submitError,
    isSubmitting: runner.isSubmitting,
    selectRating: draft.selectRating,
    changeComment: draft.changeComment,
    resetDraft: draft.resetDraft,
    submit,
  };
}
