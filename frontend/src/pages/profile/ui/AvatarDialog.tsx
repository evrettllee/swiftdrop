import { type ChangeEvent, useRef } from 'react';
import { getInitials } from '@/shared/lib/format';
import { Avatar } from '@/shared/ui/avatar';
import { Button } from '@/shared/ui/button';
import { Dialog } from '@/shared/ui/dialog';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { AVATAR_INPUT_ACCEPT, AVATAR_TEXTS } from '../config/avatar';
import type { useAvatarManager } from '../model/useAvatarManager';
import { AvatarCropEditor } from './AvatarCropEditor';

type AvatarDialogProps = {
  firstName: string;
  lastName: string;
  currentAvatarUrl: string | null;
  manager: ReturnType<typeof useAvatarManager>;
};

function AvatarDialogActions({
  isCropMode,
  hasCurrentAvatar,
  manager,
}: {
  isCropMode: boolean;
  hasCurrentAvatar: boolean;
  manager: ReturnType<typeof useAvatarManager>;
}) {
  const isBusy = manager.isPreparing || manager.isUploading || manager.isDeleting;
  return (
    <>
      <Button
        variant="primary"
        loading={manager.isUploading}
        disabled={
          !isCropMode || manager.selectedFile === null || manager.isPreparing || manager.isDeleting
        }
        onClick={() => void manager.saveAvatar()}
      >
        {manager.isUploading ? AVATAR_TEXTS.SAVING : AVATAR_TEXTS.SAVE}
      </Button>
      {hasCurrentAvatar ? (
        <Button
          variant="danger"
          loading={manager.isDeleting}
          disabled={manager.isPreparing || manager.isUploading}
          onClick={() => void manager.removeAvatar()}
        >
          {manager.isDeleting ? AVATAR_TEXTS.DELETING : AVATAR_TEXTS.DELETE}
        </Button>
      ) : null}
      <Button variant="secondary" disabled={isBusy} onClick={manager.closeDialog}>
        {AVATAR_TEXTS.CANCEL}
      </Button>
    </>
  );
}

export function AvatarDialog({
  firstName,
  lastName,
  currentAvatarUrl,
  manager,
}: AvatarDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const initials = getInitials(firstName, lastName);
  const hasCurrentAvatar = currentAvatarUrl !== null && currentAvatarUrl !== '';
  const isCropMode = manager.previewUrl !== null && manager.imageSize !== null;
  const isBusy = manager.isPreparing || manager.isUploading || manager.isDeleting;
  const activeError = manager.validationError ?? manager.submitError;

  function handleFileChange(event: ChangeEvent<HTMLInputElement>): void {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    manager.selectFile(file);
  }

  return (
    <Dialog
      width="wide"
      isOpen={manager.isOpen}
      onClose={manager.closeDialog}
      title={isCropMode ? AVATAR_TEXTS.CROP_TITLE : AVATAR_TEXTS.DIALOG_TITLE}
      actions={
        <AvatarDialogActions
          isCropMode={isCropMode}
          hasCurrentAvatar={hasCurrentAvatar}
          manager={manager}
        />
      }
    >
      <div className="flex flex-col items-center gap-4">
        {isCropMode && manager.previewUrl !== null && manager.imageSize !== null ? (
          <AvatarCropEditor
            previewUrl={manager.previewUrl}
            imageSize={manager.imageSize}
            crop={manager.crop}
            disabled={isBusy}
            onChangeCrop={manager.updateCrop}
            onResetCrop={manager.resetCrop}
          />
        ) : (
          <Avatar
            size="large"
            initials={initials}
            src={currentAvatarUrl}
            alt={AVATAR_TEXTS.CURRENT_ALT}
          />
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept={AVATAR_INPUT_ACCEPT}
          onChange={handleFileChange}
          className="sr-only"
          aria-label={AVATAR_TEXTS.SELECT_FILE}
        />
        <Button
          variant="secondary"
          loading={manager.isPreparing}
          disabled={manager.isUploading || manager.isDeleting}
          onClick={() => fileInputRef.current?.click()}
        >
          {hasCurrentAvatar || isCropMode ? AVATAR_TEXTS.REPLACE_FILE : AVATAR_TEXTS.SELECT_FILE}
        </Button>
        <p className="text-center text-small text-fg-secondary">{AVATAR_TEXTS.HINT}</p>
      </div>
      {activeError === null ? null : <InlineAlert variant="error">{activeError}</InlineAlert>}
    </Dialog>
  );
}
