import { useCallback, useState } from 'react';

type DraftState = {
  contextKey: string;
  rating: number | null;
  comment: string;
  ratingError: string | null;
  commentError: string | null;
  submitError: string | null;
};

const EMPTY_DRAFT: DraftState = {
  contextKey: '',
  rating: null,
  comment: '',
  ratingError: null,
  commentError: null,
  submitError: null,
};

const NO_ERRORS = { ratingError: null, commentError: null, submitError: null } as const;

function currentDraft(state: DraftState, contextKey: string): DraftState {
  return state.contextKey === contextKey ? state : { ...EMPTY_DRAFT, contextKey };
}

export function useReviewDraft(contextKey: string) {
  const [state, setState] = useState<DraftState>(() => ({ ...EMPTY_DRAFT, contextKey }));
  const active = currentDraft(state, contextKey);

  const patch = useCallback(
    (changes: Partial<Omit<DraftState, 'contextKey'>>) => {
      setState((prev) => ({ ...currentDraft(prev, contextKey), ...changes }));
    },
    [contextKey],
  );

  const clearErrors = useCallback(() => patch(NO_ERRORS), [patch]);
  const selectRating = useCallback((rating: number) => patch({ rating, ...NO_ERRORS }), [patch]);
  const changeComment = useCallback((comment: string) => patch({ comment, ...NO_ERRORS }), [patch]);
  const setValidationErrors = useCallback(
    (ratingMsg?: string, commentMsg?: string) => {
      patch({
        ratingError: ratingMsg ?? null,
        commentError: commentMsg ?? null,
        submitError: null,
      });
    },
    [patch],
  );
  const setSubmitError = useCallback(
    (submitError: string | null) => patch({ submitError }),
    [patch],
  );

  return {
    rating: active.rating,
    comment: active.comment,
    ratingError: active.ratingError,
    commentError: active.commentError,
    submitError: active.submitError,
    selectRating,
    changeComment,
    setValidationErrors,
    setSubmitError,
    clearErrors,
  };
}
