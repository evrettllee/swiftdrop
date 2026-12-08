import { ImageIcon } from '@phosphor-icons/react';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { IconButton } from '@/shared/ui/icon-button';
import { Tooltip } from '@/shared/ui/tooltip';

type AttachPhotoButtonProps = {
  label: string;
  hint: string;
  disabled: boolean;
  onClick: () => void;
};

export function AttachPhotoButton({ label, hint, disabled, onClick }: AttachPhotoButtonProps) {
  return (
    <Tooltip content={hint} enabled={!disabled}>
      <IconButton
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
        className="shrink-0 text-fg-secondary hover:text-fg"
      >
        <ImageIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
      </IconButton>
    </Tooltip>
  );
}
