import { Button } from '@/shared/ui/button';
import { Dialog } from '@/shared/ui/dialog';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { AVATAR_TEXTS } from '../config/avatar';

type DeleteAvatarDialogProps = {
  isOpen: boolean;
  isDeleting: boolean;
  errorMessage: string | null;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
};

export function DeleteAvatarDialog({
  isOpen,
  isDeleting,
  errorMessage,
  onCancel,
  onConfirm,
}: DeleteAvatarDialogProps) {
  return (
    <Dialog
      width="default"
      isOpen={isOpen}
      onClose={onCancel}
      title={AVATAR_TEXTS.DELETE_DIALOG_TITLE}
      actions={
        <>
          <Button variant="danger" loading={isDeleting} onClick={() => void onConfirm()}>
            {isDeleting ? AVATAR_TEXTS.DELETING : AVATAR_TEXTS.DELETE_CONFIRM}
          </Button>
          <Button variant="secondary" disabled={isDeleting} onClick={onCancel}>
            {AVATAR_TEXTS.CANCEL}
          </Button>
        </>
      }
    >
      <p className="text-pretty text-fg-secondary">{AVATAR_TEXTS.DELETE_DIALOG_TEXT}</p>
      {errorMessage === null ? null : <InlineAlert variant="error">{errorMessage}</InlineAlert>}
    </Dialog>
  );
}
