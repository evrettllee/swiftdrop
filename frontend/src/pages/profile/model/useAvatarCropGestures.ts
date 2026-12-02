import { type KeyboardEvent, type PointerEvent, type WheelEvent, useRef } from 'react';
import type { AvatarDimensions } from './avatar-binary-dimensions';
import {
  type AvatarCropState,
  KEYBOARD_PAN_STEP_PX,
  KEYBOARD_ZOOM_STEP,
  panCropByScreenDelta,
  setCropZoom,
} from './avatar-crop-math';

type PointerPoint = { x: number; y: number };

type UseAvatarCropGesturesOptions = {
  imageSize: AvatarDimensions;
  stageSize: number;
  disabled: boolean;
  onChangeCrop: (updater: (prev: AvatarCropState) => AvatarCropState) => void;
  onResetCrop: () => void;
};

function handlePointerMoveWithPoints(
  event: PointerEvent<HTMLDivElement>,
  pointers: Map<number, PointerPoint>,
  imageSize: AvatarDimensions,
  stageSize: number,
  onChangeCrop: (updater: (prev: AvatarCropState) => AvatarCropState) => void,
): void {
  if (!pointers.has(event.pointerId)) {
    return;
  }
  const prevPoints = Array.from(pointers.values());
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  const nextPoints = Array.from(pointers.values());
  if (nextPoints.length === 1 && prevPoints.length === 1) {
    const dx = nextPoints[0].x - prevPoints[0].x;
    const dy = nextPoints[0].y - prevPoints[0].y;
    onChangeCrop((prev) => panCropByScreenDelta(prev, imageSize, stageSize, dx, dy));
    return;
  }
  if (nextPoints.length >= 2 && prevPoints.length >= 2) {
    const prevDist = Math.hypot(
      prevPoints[1].x - prevPoints[0].x,
      prevPoints[1].y - prevPoints[0].y,
    );
    const nextDist = Math.hypot(
      nextPoints[1].x - nextPoints[0].x,
      nextPoints[1].y - nextPoints[0].y,
    );
    const dx = (nextPoints[0].x + nextPoints[1].x) / 2 - (prevPoints[0].x + prevPoints[1].x) / 2;
    const dy = (nextPoints[0].y + nextPoints[1].y) / 2 - (prevPoints[0].y + prevPoints[1].y) / 2;
    const ratio = prevDist > 0 ? nextDist / prevDist : 1;
    onChangeCrop((prev) =>
      setCropZoom(
        panCropByScreenDelta(prev, imageSize, stageSize, dx, dy),
        imageSize,
        prev.zoom * ratio,
      ),
    );
  }
}

function handleCropKeyboardAction(
  event: KeyboardEvent<HTMLDivElement>,
  imageSize: AvatarDimensions,
  stageSize: number,
  onChangeCrop: (updater: (prev: AvatarCropState) => AvatarCropState) => void,
  onResetCrop: () => void,
): void {
  const panMap: Record<string, [number, number]> = {
    ArrowLeft: [-KEYBOARD_PAN_STEP_PX, 0],
    ArrowRight: [KEYBOARD_PAN_STEP_PX, 0],
    ArrowUp: [0, -KEYBOARD_PAN_STEP_PX],
    ArrowDown: [0, KEYBOARD_PAN_STEP_PX],
  };
  const panDelta = panMap[event.key];
  if (panDelta !== undefined) {
    event.preventDefault();
    onChangeCrop((prev) =>
      panCropByScreenDelta(prev, imageSize, stageSize, panDelta[0], panDelta[1]),
    );
    return;
  }
  if (event.key === '+' || event.key === '=') {
    event.preventDefault();
    onChangeCrop((prev) => setCropZoom(prev, imageSize, prev.zoom + KEYBOARD_ZOOM_STEP));
  } else if (event.key === '-') {
    event.preventDefault();
    onChangeCrop((prev) => setCropZoom(prev, imageSize, prev.zoom - KEYBOARD_ZOOM_STEP));
  } else if (event.key === '0') {
    event.preventDefault();
    onResetCrop();
  }
}

export function useAvatarCropGestures({
  imageSize,
  stageSize,
  disabled,
  onChangeCrop,
  onResetCrop,
}: UseAvatarCropGesturesOptions) {
  const pointersRef = useRef<Map<number, PointerPoint>>(new Map());

  return {
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      if (!disabled) {
        event.currentTarget.setPointerCapture?.(event.pointerId);
        pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      }
    },
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
      if (!disabled) {
        handlePointerMoveWithPoints(event, pointersRef.current, imageSize, stageSize, onChangeCrop);
      }
    },
    onPointerEnd: (event: PointerEvent<HTMLDivElement>) => {
      pointersRef.current.delete(event.pointerId);
    },
    onWheel: (event: WheelEvent<HTMLDivElement>) => {
      if (!disabled) {
        event.preventDefault();
        const delta = event.deltaY < 0 ? KEYBOARD_ZOOM_STEP : -KEYBOARD_ZOOM_STEP;
        onChangeCrop((prev) => setCropZoom(prev, imageSize, prev.zoom + delta));
      }
    },
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      if (!disabled) {
        handleCropKeyboardAction(event, imageSize, stageSize, onChangeCrop, onResetCrop);
      }
    },
  };
}
