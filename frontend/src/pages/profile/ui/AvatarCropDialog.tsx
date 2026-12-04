import { Button } from '@/shared/ui/button';
import { Dialog } from '@/shared/ui/dialog';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { AVATAR_TEXTS } from '../config/avatar';
import type { useAvatarManager } from '../model/useAvatarManager';
import { AvatarCropEditor } from './AvatarCropEditor';

type AvatarCropDialogProps = {
  manager: ReturnType<typeof useAvatarManager>;
  onSelectAnother: () => void;
};

export function AvatarCropDialog({ manager, onSelectAnother }: AvatarCropDialogProps) {
  const isBusy = manager.isPreparing || manager.isUploading || manager.isDeleting;
  const activeError = manager.validationError ?? manager.submitError;

  return (
    <Dialog
      width="wide"
      isBodyScrolling
      isOpen={manager.isCropOpen}
      onClose={manager.closeCrop}
      title={AVATAR_TEXTS.CROP_TITLE}
      actions={
        <>
          <Button
            variant="primary"
            loading={manager.isUploading}
            disabled={!manager.isCropOpen || manager.selectedFile === null || manager.isPreparing}
            onClick={() => void manager.saveAvatar()}
          >
            {manager.isUploading ? AVATAR_TEXTS.SAVING : AVATAR_TEXTS.SAVE}
          </Button>
          <Button variant="secondary" disabled={isBusy} onClick={manager.closeCrop}>
            {AVATAR_TEXTS.CANCEL}
          </Button>
        </>
      }
    >
      {manager.previewUrl !== null && manager.imageSize !== null ? (
        <AvatarCropEditor
          previewUrl={manager.previewUrl}
          imageSize={manager.imageSize}
          crop={manager.crop}
          disabled={isBusy}
          isPreparing={manager.isPreparing}
          onChangeCrop={manager.updateCrop}
          onResetCrop={manager.resetCrop}
          onSelectAnother={onSelectAnother}
        />
      ) : null}
      {activeError === null ? null : <InlineAlert variant="error">{activeError}</InlineAlert>}
    </Dialog>
  );
}
