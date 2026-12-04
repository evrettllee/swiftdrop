import { useEffect, useRef, useState } from 'react';
import { AVATAR_TEXTS } from '../config/avatar';
import type { AvatarDimensions } from '../model/avatar-binary-dimensions';
import { type AvatarCropState, computeDisplayMetrics } from '../model/avatar-crop-math';
import { useAvatarCropGestures } from '../model/useAvatarCropGestures';

type AvatarCropStageProps = {
  previewUrl: string;
  imageSize: AvatarDimensions;
  crop: AvatarCropState;
  disabled: boolean;
  onChangeCrop: (updater: (prev: AvatarCropState) => AvatarCropState) => void;
  onResetCrop: () => void;
};

export function AvatarCropStage({
  previewUrl,
  imageSize,
  crop,
  disabled,
  onChangeCrop,
  onResetCrop,
}: AvatarCropStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState(336);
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
    <div
      ref={stageRef}
      data-theme="dark"
      role="application"
      aria-label={AVATAR_TEXTS.CROP_HINT}
      tabIndex={disabled ? -1 : 0}
      onPointerDown={gestures.onPointerDown}
      onPointerMove={gestures.onPointerMove}
      onPointerUp={gestures.onPointerEnd}
      onPointerCancel={gestures.onPointerEnd}
      onWheel={gestures.onWheel}
      onKeyDown={gestures.onKeyDown}
      className="relative aspect-square w-[min(100%,clamp(14rem,calc(90dvh-22rem),21rem))] touch-none overflow-hidden rounded-lg border border-border bg-surface select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-grab active:cursor-grabbing"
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
        className="pointer-events-none absolute inset-0 rounded-full border border-inverse/75 ring-1 ring-inset ring-page/25 shadow-[0_0_0_9999px_var(--scrim)]"
      />
    </div>
  );
}
