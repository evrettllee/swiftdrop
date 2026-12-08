import { useState } from 'react';
import { ApiError, deleteOrderReview, getApiErrorMessage, HTTP_STATUS } from '@/shared/api';
import { Button } from '@/shared/ui/button';
import { Dialog } from '@/shared/ui/dialog';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { ORDER_REVIEW_TEXTS } from '../config/texts';

type DeleteReviewDialogProps = {
  orderId: number;
  isOpen: boolean;
  onClose: () => void;
  onDeleted: () => void;
  onConflict: () => void;
};

export function DeleteReviewDialog({
  orderId,
  isOpen,
  onClose,
  onDeleted,
  onConflict,
}: DeleteReviewDialogProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function handleClose(): void {
    if (isDeleting) {
      return;
    }
    setErrorMessage(null);
    onClose();
  }

  async function handleConfirm(): Promise<void> {
    if (isDeleting) {
      return;
    }
    setIsDeleting(true);
    setErrorMessage(null);
    try {
      await deleteOrderReview(orderId);
      onDeleted();
    } catch (error) {
      setErrorMessage(getApiErrorMessage(error, ORDER_REVIEW_TEXTS.DELETE_FAILED));
      if (error instanceof ApiError && error.status === HTTP_STATUS.CONFLICT) {
        onConflict();
      }
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <Dialog
      isOpen={isOpen}
      onClose={handleClose}
      title={ORDER_REVIEW_TEXTS.DELETE_CONFIRM_TITLE}
      actions={
        <>
          <Button
            variant="danger"
            loading={isDeleting}
            disabled={isDeleting}
            onClick={() => void handleConfirm()}
          >
            {ORDER_REVIEW_TEXTS.DELETE_CONFIRM_ACTION}
          </Button>
          <Button variant="secondary" disabled={isDeleting} onClick={handleClose}>
            {ORDER_REVIEW_TEXTS.CANCEL}
          </Button>
        </>
      }
    >
      {errorMessage === null ? null : <InlineAlert variant="error">{errorMessage}</InlineAlert>}
      <p>{ORDER_REVIEW_TEXTS.DELETE_CONFIRM_TEXT}</p>
    </Dialog>
  );
}
