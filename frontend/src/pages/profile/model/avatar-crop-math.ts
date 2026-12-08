import type { AvatarDimensions } from './avatar-binary-dimensions';

export const MIN_AVATAR_ZOOM = 1;
export const MAX_AVATAR_ZOOM = 4;
export const ZOOM_SLIDER_STEP = 0.05;
export const KEYBOARD_PAN_STEP_PX = 16;
export const KEYBOARD_ZOOM_STEP = 0.2;

export type AvatarCropState = {
  zoom: number;
  centerX: number;
  centerY: number;
};

export const INITIAL_AVATAR_CROP: AvatarCropState = {
  zoom: MIN_AVATAR_ZOOM,
  centerX: 0.5,
  centerY: 0.5,
};

export type CropDisplayMetrics = {
  renderWidth: number;
  renderHeight: number;
  offsetX: number;
  offsetY: number;
};

export type ExportSourceRect = {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
};

function clampValue(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function clampAvatarZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) {
    return MIN_AVATAR_ZOOM;
  }
  return clampValue(zoom, MIN_AVATAR_ZOOM, MAX_AVATAR_ZOOM);
}

export function computeCropSidePx(imageSize: AvatarDimensions, zoom: number): number {
  const safeZoom = clampAvatarZoom(zoom);
  return Math.min(imageSize.width, imageSize.height) / safeZoom;
}

export function clampAvatarCrop(
  crop: AvatarCropState,
  imageSize: AvatarDimensions,
): AvatarCropState {
  const zoom = clampAvatarZoom(crop.zoom);
  const cropSide = computeCropSidePx(imageSize, zoom);
  const halfFracX = cropSide / (2 * imageSize.width);
  const halfFracY = cropSide / (2 * imageSize.height);

  return {
    zoom,
    centerX: halfFracX >= 0.5 ? 0.5 : clampValue(crop.centerX, halfFracX, 1 - halfFracX),
    centerY: halfFracY >= 0.5 ? 0.5 : clampValue(crop.centerY, halfFracY, 1 - halfFracY),
  };
}

export function computeDisplayMetrics(
  crop: AvatarCropState,
  imageSize: AvatarDimensions,
  stageSize: number,
): CropDisplayMetrics {
  const clamped = clampAvatarCrop(crop, imageSize);
  const cropSide = computeCropSidePx(imageSize, clamped.zoom);
  const scale = stageSize / cropSide;
  const renderWidth = imageSize.width * scale;
  const renderHeight = imageSize.height * scale;

  return {
    renderWidth,
    renderHeight,
    offsetX: stageSize / 2 - clamped.centerX * renderWidth,
    offsetY: stageSize / 2 - clamped.centerY * renderHeight,
  };
}

export function panCropByScreenDelta(
  crop: AvatarCropState,
  imageSize: AvatarDimensions,
  stageSize: number,
  dxScreen: number,
  dyScreen: number,
): AvatarCropState {
  if (stageSize <= 0) {
    return clampAvatarCrop(crop, imageSize);
  }
  const metrics = computeDisplayMetrics(crop, imageSize, stageSize);
  const deltaCenterX = metrics.renderWidth > 0 ? -dxScreen / metrics.renderWidth : 0;
  const deltaCenterY = metrics.renderHeight > 0 ? -dyScreen / metrics.renderHeight : 0;

  return clampAvatarCrop(
    {
      zoom: crop.zoom,
      centerX: crop.centerX + deltaCenterX,
      centerY: crop.centerY + deltaCenterY,
    },
    imageSize,
  );
}

export function setCropZoom(
  crop: AvatarCropState,
  imageSize: AvatarDimensions,
  nextZoom: number,
): AvatarCropState {
  return clampAvatarCrop({ ...crop, zoom: nextZoom }, imageSize);
}

export function computeExportSourceRect(
  crop: AvatarCropState,
  imageSize: AvatarDimensions,
): ExportSourceRect {
  const clamped = clampAvatarCrop(crop, imageSize);
  const side = computeCropSidePx(imageSize, clamped.zoom);
  const sx = clampValue(clamped.centerX * imageSize.width - side / 2, 0, imageSize.width - side);
  const sy = clampValue(clamped.centerY * imageSize.height - side / 2, 0, imageSize.height - side);

  return { sx, sy, sw: side, sh: side };
}

export function isDefaultAvatarCrop(crop: AvatarCropState): boolean {
  return (
    Math.abs(crop.zoom - INITIAL_AVATAR_CROP.zoom) < 1e-4 &&
    Math.abs(crop.centerX - INITIAL_AVATAR_CROP.centerX) < 1e-4 &&
    Math.abs(crop.centerY - INITIAL_AVATAR_CROP.centerY) < 1e-4
  );
}
