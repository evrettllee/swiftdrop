import { useEffect, useRef, useState } from 'react';
import { AVATAR_TEXTS } from '../config/avatar';
import type { AvatarDimensions } from '../model/avatar-binary-dimensions';
import {
  type AvatarCropState,
  computeDisplayMetrics,
  setCropZoom,
} from '../model/avatar-crop-math';
import { useAvatarCropGestures } from '../model/useAvatarCropGestures';
import { AvatarCropZoomBar } from './AvatarCropZoomBar';

type AvatarCropEditorProps = {
  previewUrl: string;
  imageSize: AvatarDimensions;
  crop: AvatarCropState;
  disabled: boolean;
  onChangeCrop: (updater: (prev: AvatarCropState) => AvatarCropState) => void;
  onResetCrop: () => void;
};

export function AvatarCropEditor({
  previewUrl,
  imageSize,
  crop,
  disabled,
  onChangeCrop,
  onResetCrop,
}: AvatarCropEditorProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState(288);
  const gestures = useAvatarCropGestures({
    imageSize,
    stageSize,
    disabled,
    onChangeCrop,
    onResetCrop,
  });

  useEffect(() => {
    const element = stageRef.current;
    if (element === null || typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const updateSize = () => {
      const next = Math.round(element.clientWidth);
      if (next > 0) {
        setStageSize(next);
      }
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const metrics = computeDisplayMetrics(crop, imageSize, stageSize);

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div
        ref={stageRef}
        role="application"
        aria-label={AVATAR_TEXTS.CROP_HINT}
        tabIndex={disabled ? -1 : 0}
        onPointerDown={gestures.onPointerDown}
        onPointerMove={gestures.onPointerMove}
        onPointerUp={gestures.onPointerEnd}
        onPointerCancel={gestures.onPointerEnd}
        onWheel={gestures.onWheel}
        onKeyDown={gestures.onKeyDown}
        className="relative aspect-square w-60 touch-none overflow-hidden rounded-lg bg-surface-muted ring-1 ring-border select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:w-72 cursor-grab active:cursor-grabbing"
      >
        <img
          src={previewUrl}
          alt={AVATAR_TEXTS.PREVIEW_ALT}
          draggable={false}
          style={{
            width: `${metrics.renderWidth}px`,
            height: `${metrics.renderHeight}px`,
            left: `${metrics.offsetX}px`,
            top: `${metrics.offsetY}px`,
          }}
          className="pointer-events-none absolute max-h-none max-w-none select-none"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-inverse/80 shadow-[0_0_0_9999px_var(--scrim)]"
        />
      </div>
      <p className="text-center text-small text-fg-secondary">{AVATAR_TEXTS.CROP_HINT}</p>
      <AvatarCropZoomBar
        crop={crop}
        disabled={disabled}
        onChangeZoom={(nextZoom) => onChangeCrop((prev) => setCropZoom(prev, imageSize, nextZoom))}
        onResetCrop={onResetCrop}
      />
    </div>
  );
}
