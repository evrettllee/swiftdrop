import { useCallback, useState } from 'react';
import {
  dismissPostDeliveryPrompt,
  isWithinReviewWindow,
  ORDER_REVIEW_TEXTS,
  useReviewForm,
} from '@/features/order-review';
import { ORDER_STATUS, type OrderReviewSummary, type OrderStatus } from '@/shared/api';
import { useMinuteNow } from '@/shared/lib/clock';
import { useAuthStore } from '@/shared/session';
import { showToast } from '@/shared/ui/toast';

const REVIEW_TOAST_KEY = 'order-review-lifecycle';

type ViewState = {
  contextKey: string;
  override?: OrderReviewSummary | null;
  isEditing: boolean;
  isDeleteOpen: boolean;
  statusMessage: string | null;
};

type UseOrderReviewOptions = {
  orderId: number;
  status: OrderStatus;
  initialReview: OrderReviewSummary | null;
  onChanged: () => void;
};

function notifyReviewOutcome(title: string, text: string): void {
  showToast({ key: REVIEW_TOAST_KEY, variant: 'success', title, text });
}

function emptyViewState(contextKey: string): ViewState {
  return { contextKey, isEditing: false, isDeleteOpen: false, statusMessage: null };
}

function useViewState(contextKey: string) {
  const [state, setState] = useState<ViewState>(() => emptyViewState(contextKey));
  const active = state.contextKey === contextKey ? state : emptyViewState(contextKey);
  const patch = useCallback(
    (changes: Partial<Omit<ViewState, 'contextKey'>>) =>
      setState((prev) => ({
        ...(prev.contextKey === contextKey ? prev : emptyViewState(contextKey)),
        ...changes,
      })),
    [contextKey],
  );
  const reset = useCallback(() => setState(emptyViewState(contextKey)), [contextKey]);
  return { active, patch, reset };
}

function useReviewHandlers(options: {
  orderId: number;
  userId: number | null;
  isEditing: boolean;
  patch: (changes: Partial<Omit<ViewState, 'contextKey'>>) => void;
  reset: () => void;
  onChanged: () => void;
}) {
  const { orderId, userId, isEditing, patch, reset, onChanged } = options;
  const resetOnConflict = useCallback(() => {
    reset();
    onChanged();
  }, [onChanged, reset]);

  const handleSuccess = useCallback(
    (saved: OrderReviewSummary) => {
      if (userId !== null) dismissPostDeliveryPrompt(userId, orderId);
      const message = isEditing
        ? ORDER_REVIEW_TEXTS.UPDATE_SUCCESS
        : ORDER_REVIEW_TEXTS.SUBMIT_SUCCESS;
      patch({ override: saved, isEditing: false, statusMessage: message });
      notifyReviewOutcome(message, ORDER_REVIEW_TEXTS.FORM_SUBTITLE);
      onChanged();
    },
    [isEditing, onChanged, orderId, patch, userId],
  );

  const handleDeleted = useCallback(() => {
    patch({
      override: null,
      isEditing: false,
      isDeleteOpen: false,
      statusMessage: ORDER_REVIEW_TEXTS.DELETE_SUCCESS,
    });
    notifyReviewOutcome(ORDER_REVIEW_TEXTS.DELETE_SUCCESS, ORDER_REVIEW_TEXTS.DELETE_SUCCESS_TEXT);
    onChanged();
  }, [onChanged, patch]);

  return { resetOnConflict, handleSuccess, handleDeleted };
}

export function useOrderReview({
  orderId,
  status,
  initialReview,
  onChanged,
}: UseOrderReviewOptions) {
  const userId = useAuthStore((state) => state.user?.userId ?? null);
  const sessionEpoch = useAuthStore((state) => state.sessionEpoch);
  const contextKey = `${sessionEpoch}:${orderId}`;
  const { active, patch, reset } = useViewState(contextKey);
  const review = active.override === undefined ? initialReview : active.override;
  const isEditing = active.isEditing && review !== null;
  const nowMs = useMinuteNow();
  const { resetOnConflict, handleSuccess, handleDeleted } = useReviewHandlers({
    orderId,
    userId,
    isEditing,
    patch,
    reset,
    onChanged,
  });

  const form = useReviewForm({
    orderId,
    initialReview: isEditing ? review : null,
    enabled: status === ORDER_STATUS.DELIVERED && (review === null || isEditing),
    onSuccess: handleSuccess,
    onConflict: resetOnConflict,
  });

  return {
    review,
    canManage: review !== null && isWithinReviewWindow(review.createdAt, new Date(nowMs)),
    isEditing,
    isDeleteOpen: active.isDeleteOpen && review !== null,
    statusMessage: active.statusMessage,
    form,
    startEdit: () => patch({ isEditing: true }),
    cancelEdit: () => {
      form.resetDraft();
      patch({ isEditing: false });
    },
    openDelete: () => patch({ isDeleteOpen: true }),
    closeDelete: () => patch({ isDeleteOpen: false }),
    handleDeleted,
    handleDeleteConflict: resetOnConflict,
  };
}
