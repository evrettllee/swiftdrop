import type { ReactNode } from 'react';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { Skeleton } from '@/shared/ui/skeleton';
import { getImageViewerPresentation, type ImageViewerShape } from './image-viewer-presentation';

type ImageViewerContentProps = {
  src: string;
  alt: string;
  shape: ImageViewerShape;
  hasGallery: boolean;
  errorText: string;
  isLoaded: boolean;
  isFailed: boolean;
  onLoad: () => void;
  onError: () => void;
};

export function ImageViewerContent({
  src,
  alt,
  shape,
  hasGallery,
  errorText,
  isLoaded,
  isFailed,
  onLoad,
  onError,
}: ImageViewerContentProps): ReactNode {
  if (isFailed) {
    return (
      <div
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-sm rounded-lg border border-border-elevated bg-surface p-4 shadow-lg"
      >
        <InlineAlert variant="error">{errorText}</InlineAlert>
      </div>
    );
  }

  const presentation = getImageViewerPresentation(shape, isLoaded, hasGallery);

  return (
    <div onClick={(event) => event.stopPropagation()} className={presentation.frameClass}>
      {isLoaded ? null : <Skeleton className={presentation.skeletonClass} />}
      <img
        src={src}
        alt={alt}
        draggable={false}
        onLoad={onLoad}
        onError={onError}
        className={presentation.imageClass}
      />
    </div>
  );
}
