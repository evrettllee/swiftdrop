import { useCallback, useState } from 'react';

type DraftState = {
  contextKey: string;
  rating: number | null;
  comment: string;
  ratingError: string | null;
  commentError: string | null;
  submitError: string | null;
};

type InitialDraftValues = {
  rating: number | null;
  comment: string;
};

const EMPTY_VALUES: InitialDraftValues = { rating: null, comment: '' };
const NO_ERRORS = { ratingError: null, commentError: null, submitError: null } as const;

function createDraft(contextKey: string, initial: InitialDraftValues): DraftState {
  return {
    contextKey,
    rating: initial.rating,
    comment: initial.comment,
    ...NO_ERRORS,
  };
}

function currentDraft(
  state: DraftState,
  contextKey: string,
  initial: InitialDraftValues,
): DraftState {
  return state.contextKey === contextKey ? state : createDraft(contextKey, initial);
}

export function useReviewDraft(contextKey: string, initial: InitialDraftValues = EMPTY_VALUES) {
  const [state, setState] = useState<DraftState>(() => createDraft(contextKey, initial));
  const active = currentDraft(state, contextKey, initial);

  const patch = useCallback(
    (changes: Partial<Omit<DraftState, 'contextKey'>>) => {
      setState((prev) => ({ ...currentDraft(prev, contextKey, initial), ...changes }));
    },
    [contextKey, initial],
  );

  const clearErrors = useCallback(() => patch(NO_ERRORS), [patch]);
  const selectRating = useCallback((rating: number) => patch({ rating, ...NO_ERRORS }), [patch]);
  const changeComment = useCallback((comment: string) => patch({ comment, ...NO_ERRORS }), [patch]);
  const resetDraft = useCallback(
    () => setState(createDraft(contextKey, initial)),
    [contextKey, initial],
  );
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
    resetDraft,
  };
}
