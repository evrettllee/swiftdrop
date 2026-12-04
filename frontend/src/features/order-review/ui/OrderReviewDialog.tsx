import { useId } from 'react';
import type { OrderReviewItem } from '@/shared/api';
import { useAuthStore } from '@/shared/session';
import { Button } from '@/shared/ui/button';
import { Dialog } from '@/shared/ui/dialog';
import { showToast } from '@/shared/ui/toast';
import { ORDER_REVIEW_TEXTS } from '../config/texts';
import { dismissPostDeliveryPrompt } from '../model/post-delivery-prompt';
import { useReviewForm } from '../model/useReviewForm';
import { ReviewForm } from './ReviewForm';

const DIALOG_TOAST_KEY = 'order-review-dialog-submitted';

type OrderReviewDialogProps = {
  orderId: number | null;
  onClose: () => void;
  onSubmitted?: (review: OrderReviewItem) => void;
  onConflict?: () => void;
};

function OrderReviewDialogBody({
  orderId,
  onClose,
  onSubmitted,
  onConflict,
}: {
  orderId: number;
  onClose: () => void;
  onSubmitted?: (review: OrderReviewItem) => void;
  onConflict?: () => void;
}) {
  const formId = useId();
  const userId = useAuthStore((state) => state.user?.userId ?? null);
  const model = useReviewForm({
    orderId,
    onSuccess: (created) => {
      if (userId !== null) {
        dismissPostDeliveryPrompt(userId, created.orderId);
      }
      showToast({
        key: DIALOG_TOAST_KEY,
        variant: 'success',
        title: ORDER_REVIEW_TEXTS.SUBMIT_SUCCESS,
        text: ORDER_REVIEW_TEXTS.FORM_SUBTITLE,
      });
      onSubmitted?.(created);
      onClose();
    },
    onConflict,
  });

  function handleClose(): void {
    if (model.isSubmitting) {
      return;
    }
    model.resetDraft();
    onClose();
  }

  return (
    <Dialog
      width="wide"
      isOpen
      onClose={handleClose}
      title={ORDER_REVIEW_TEXTS.FORM_TITLE}
      actions={
        <>
          <Button
            type="submit"
            form={formId}
            loading={model.isSubmitting}
            disabled={model.isSubmitting}
          >
            {ORDER_REVIEW_TEXTS.SUBMIT}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={model.isSubmitting}
            onClick={handleClose}
          >
            {ORDER_REVIEW_TEXTS.CANCEL}
          </Button>
        </>
      }
    >
      <p className="text-small text-fg-secondary">{ORDER_REVIEW_TEXTS.FORM_SUBTITLE}</p>
      <ReviewForm formId={formId} model={model} hideActions />
    </Dialog>
  );
}

export function OrderReviewDialog({
  orderId,
  onClose,
  onSubmitted,
  onConflict,
}: OrderReviewDialogProps) {
  if (orderId === null) {
    return null;
  }

  return (
    <OrderReviewDialogBody
      orderId={orderId}
      onClose={onClose}
      onSubmitted={onSubmitted}
      onConflict={onConflict}
    />
  );
}
