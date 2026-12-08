import { ArrowCounterClockwiseIcon, UploadSimpleIcon } from '@phosphor-icons/react';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { AVATAR_TEXTS } from '../config/avatar';
import type { AvatarDimensions } from '../model/avatar-binary-dimensions';
import { type AvatarCropState, isDefaultAvatarCrop, setCropZoom } from '../model/avatar-crop-math';
import { AvatarCropStage } from './AvatarCropStage';
import { AvatarCropZoomBar } from './AvatarCropZoomBar';

type AvatarCropEditorProps = {
  previewUrl: string;
  imageSize: AvatarDimensions;
  crop: AvatarCropState;
  disabled: boolean;
  isPreparing: boolean;
  onChangeCrop: (updater: (prev: AvatarCropState) => AvatarCropState) => void;
  onResetCrop: () => void;
  onSelectAnother: () => void;
};

export function AvatarCropEditor({
  previewUrl,
  imageSize,
  crop,
  disabled,
  isPreparing,
  onChangeCrop,
  onResetCrop,
  onSelectAnother,
}: AvatarCropEditorProps) {
  return (
    <div className="flex w-full flex-col items-center gap-3">
      <AvatarCropStage
        previewUrl={previewUrl}
        imageSize={imageSize}
        crop={crop}
        disabled={disabled}
        onChangeCrop={onChangeCrop}
        onResetCrop={onResetCrop}
      />
      <p className="text-center text-small text-fg-secondary">{AVATAR_TEXTS.CROP_HINT}</p>
      <AvatarCropZoomBar
        crop={crop}
        disabled={disabled}
        onChangeZoom={(nextZoom) => onChangeCrop((prev) => setCropZoom(prev, imageSize, nextZoom))}
      />
      <div className="flex w-full flex-wrap items-center justify-between gap-2">
        <Button
          variant="text"
          loading={isPreparing}
          disabled={disabled}
          icon={
            <UploadSimpleIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
          }
          onClick={onSelectAnother}
        >
          {AVATAR_TEXTS.REPLACE_FILE}
        </Button>
        <Button
          variant="text"
          disabled={disabled || isDefaultAvatarCrop(crop)}
          icon={
            <ArrowCounterClockwiseIcon
              size={ICON_SIZE.MEDIUM}
              weight={ICON_WEIGHT}
              aria-hidden="true"
            />
          }
          onClick={onResetCrop}
        >
          {AVATAR_TEXTS.RESET_CROP}
        </Button>
      </div>
    </div>
  );
}
