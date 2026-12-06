export const IMAGE_VIEWER_SHAPE = {
  ORIGINAL: 'original',
  CIRCLE: 'circle',
} as const;

export type ImageViewerShape = (typeof IMAGE_VIEWER_SHAPE)[keyof typeof IMAGE_VIEWER_SHAPE];

export type ImageViewerItem = {
  src: string;
  alt?: string;
};

const CIRCLE_FRAME_CLASS =
  'relative aspect-square size-[min(28rem,calc(100vw-3rem-env(safe-area-inset-left)-env(safe-area-inset-right)),calc(100dvh-9rem-env(safe-area-inset-top)-env(safe-area-inset-bottom)))] overflow-hidden rounded-full bg-field ring-1 ring-inset ring-fg/20';

const ORIGINAL_FRAME_CLASS = 'relative flex max-h-full max-w-full items-center justify-center';

const CIRCLE_IMAGE_BASE_CLASS = 'block size-full object-cover select-none';

const ORIGINAL_IMAGE_BASE_CLASS =
  'block max-h-[calc(100dvh-6rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] max-w-[calc(100vw-2rem-env(safe-area-inset-left)-env(safe-area-inset-right))] rounded-lg bg-surface-muted object-contain ring-1 ring-border-elevated select-none';

const GALLERY_IMAGE_BASE_CLASS =
  'block max-h-[calc(100dvh-10rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] max-w-[calc(100vw-2rem-env(safe-area-inset-left)-env(safe-area-inset-right))] rounded-lg bg-surface-muted object-contain ring-1 ring-border-elevated select-none lg:max-h-[calc(100dvh-7rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] lg:max-w-[calc(100vw-11rem-env(safe-area-inset-left)-env(safe-area-inset-right))]';

const CIRCLE_SKELETON_CLASS = 'size-full rounded-full';
const ORIGINAL_SKELETON_CLASS = 'aspect-square w-[min(24rem,calc(100vw-2rem))] rounded-lg';

export function clampGalleryIndex(index: number, total: number): number {
  if (total <= 0) {
    return 0;
  }

  return Math.min(Math.max(0, Math.trunc(index)), total - 1);
}

export function resolveGalleryStep(index: number, total: number, delta: number): number {
  return clampGalleryIndex(index + delta, total);
}

export function resolveViewerItems(
  src: string | null,
  alt: string,
  items?: readonly ImageViewerItem[],
): ImageViewerItem[] {
  if (items && items.length > 0) {
    return items.filter((item) => item.src !== '');
  }

  return src !== null && src !== '' ? [{ src, alt }] : [];
}

export function getImageViewerPresentation(
  shape: ImageViewerShape,
  isLoaded: boolean,
  hasGallery = false,
): {
  frameClass: string;
  skeletonClass: string;
  imageClass: string;
} {
  const isCircle = shape === IMAGE_VIEWER_SHAPE.CIRCLE;
  const baseImageClass = isCircle
    ? CIRCLE_IMAGE_BASE_CLASS
    : hasGallery
      ? GALLERY_IMAGE_BASE_CLASS
      : ORIGINAL_IMAGE_BASE_CLASS;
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
