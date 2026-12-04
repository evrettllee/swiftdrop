export const IMAGE_VIEWER_SHAPE = {
  ORIGINAL: 'original',
  CIRCLE: 'circle',
} as const;

export type ImageViewerShape = (typeof IMAGE_VIEWER_SHAPE)[keyof typeof IMAGE_VIEWER_SHAPE];

const CIRCLE_FRAME_CLASS =
  'relative aspect-square size-[min(28rem,calc(100vw-3rem-env(safe-area-inset-left)-env(safe-area-inset-right)),calc(100dvh-9rem-env(safe-area-inset-top)-env(safe-area-inset-bottom)))] overflow-hidden rounded-full bg-field ring-1 ring-inset ring-fg/20';

const ORIGINAL_FRAME_CLASS = 'relative flex max-h-full max-w-full items-center justify-center';

const CIRCLE_IMAGE_BASE_CLASS = 'block size-full object-cover select-none';

const ORIGINAL_IMAGE_BASE_CLASS =
  'block max-h-[calc(100dvh-6rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] max-w-[calc(100vw-2rem-env(safe-area-inset-left)-env(safe-area-inset-right))] rounded-lg bg-surface-muted object-contain ring-1 ring-border-elevated select-none';

const CIRCLE_SKELETON_CLASS = 'size-full rounded-full';
const ORIGINAL_SKELETON_CLASS = 'aspect-square w-[min(24rem,calc(100vw-2rem))] rounded-lg';

export function getImageViewerPresentation(
  shape: ImageViewerShape,
  isLoaded: boolean,
): {
  frameClass: string;
  skeletonClass: string;
  imageClass: string;
} {
  const isCircle = shape === IMAGE_VIEWER_SHAPE.CIRCLE;
  const baseImageClass = isCircle ? CIRCLE_IMAGE_BASE_CLASS : ORIGINAL_IMAGE_BASE_CLASS;
  const visibilityClass = isLoaded
    ? 'opacity-100'
    : isCircle
      ? 'pointer-events-none absolute inset-0 opacity-0'
      : 'pointer-events-none absolute opacity-0';

  return {
    frameClass: isCircle ? CIRCLE_FRAME_CLASS : ORIGINAL_FRAME_CLASS,
    skeletonClass: isCircle ? CIRCLE_SKELETON_CLASS : ORIGINAL_SKELETON_CLASS,
    imageClass: `${baseImageClass} ${visibilityClass}`,
  };
}
