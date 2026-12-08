import { formatSavedAddressLine, type SavedAddress } from '@/entities/saved-address';
import { Button } from '@/shared/ui/button';
import { Dialog } from '@/shared/ui/dialog';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { ADDRESSES_TEXTS } from '../config/texts';

type DeleteAddressDialogProps = {
  target: SavedAddress | null;
  isDeleting: boolean;
  errorMessage: string | null;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
};

export function DeleteAddressDialog({
  target,
  isDeleting,
  errorMessage,
  onCancel,
  onConfirm,
}: DeleteAddressDialogProps) {
  const displayName = target === null ? '' : (target.label ?? formatSavedAddressLine(target));

  return (
    <Dialog
      isOpen={target !== null}
      onClose={onCancel}
      title={ADDRESSES_TEXTS.DELETE_DIALOG_TITLE}
      actions={
        <>
          <Button variant="danger" loading={isDeleting} onClick={() => void onConfirm()}>
            {isDeleting ? ADDRESSES_TEXTS.DELETING : ADDRESSES_TEXTS.DELETE_CONFIRM}
          </Button>
          <Button variant="secondary" disabled={isDeleting} onClick={onCancel}>
            {ADDRESSES_TEXTS.CANCEL}
          </Button>
        </>
      }
    >
      <p className="text-pretty text-fg-secondary">
        {target === null ? '' : ADDRESSES_TEXTS.deleteDialogText(displayName)}
      </p>
      {errorMessage === null ? null : <InlineAlert variant="error">{errorMessage}</InlineAlert>}
    </Dialog>
  );
}
