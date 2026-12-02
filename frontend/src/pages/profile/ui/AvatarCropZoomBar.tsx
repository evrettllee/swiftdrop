import { ArrowCounterClockwiseIcon, MinusIcon, PlusIcon } from '@phosphor-icons/react';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { IconButton } from '@/shared/ui/icon-button';
import { AVATAR_TEXTS } from '../config/avatar';
import {
  isDefaultAvatarCrop,
  KEYBOARD_ZOOM_STEP,
  MAX_AVATAR_ZOOM,
  MIN_AVATAR_ZOOM,
  ZOOM_SLIDER_STEP,
  type AvatarCropState,
} from '../model/avatar-crop-math';

type AvatarCropZoomBarProps = {
  crop: AvatarCropState;
  disabled: boolean;
  onChangeZoom: (nextZoom: number) => void;
  onResetCrop: () => void;
};

export function AvatarCropZoomBar({
  crop,
  disabled,
  onChangeZoom,
  onResetCrop,
}: AvatarCropZoomBarProps) {
  const canZoomOut = crop.zoom > MIN_AVATAR_ZOOM + 1e-4;
  const canZoomIn = crop.zoom < MAX_AVATAR_ZOOM - 1e-4;

  return (
    <>
      <div className="flex w-full max-w-72 items-center gap-2">
        <IconButton
          aria-label={AVATAR_TEXTS.ZOOM_OUT}
          disabled={disabled || !canZoomOut}
          onClick={() => onChangeZoom(crop.zoom - KEYBOARD_ZOOM_STEP)}
        >
          <MinusIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
        </IconButton>
        <input
          type="range"
          min={MIN_AVATAR_ZOOM}
          max={MAX_AVATAR_ZOOM}
          step={ZOOM_SLIDER_STEP}
          value={crop.zoom}
          disabled={disabled}
          aria-label={AVATAR_TEXTS.ZOOM_LABEL}
          onChange={(event) => onChangeZoom(Number(event.currentTarget.value))}
          className="min-w-0 flex-1 accent-accent"
        />
        <IconButton
          aria-label={AVATAR_TEXTS.ZOOM_IN}
          disabled={disabled || !canZoomIn}
          onClick={() => onChangeZoom(crop.zoom + KEYBOARD_ZOOM_STEP)}
        >
          <PlusIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
        </IconButton>
      </div>
      <Button
        variant="secondary"
        icon={
          <ArrowCounterClockwiseIcon
            size={ICON_SIZE.MEDIUM}
            weight={ICON_WEIGHT}
            aria-hidden="true"
          />
        }
        disabled={disabled || isDefaultAvatarCrop(crop)}
        onClick={onResetCrop}
      >
        {AVATAR_TEXTS.RESET_CROP}
      </Button>
    </>
  );
}
