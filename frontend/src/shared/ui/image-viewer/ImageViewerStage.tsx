import { XIcon } from '@phosphor-icons/react';
import type { MouseEvent } from 'react';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { IconButton } from '@/shared/ui/icon-button';
import { ImageViewerContent } from './ImageViewerContent';
import { ImageViewerControls } from './ImageViewerControls';
import type { ImageViewerShape } from './image-viewer-presentation';
import type { useImageViewerGallery } from './useImageViewerGallery';

type ImageViewerStageProps = {
  closeLabel: string;
  alt: string;
  shape: ImageViewerShape;
  errorText: string;
  prevLabel: string;
  nextLabel: string;
  counterLabel: (current: number, total: number) => string;
  gallery: ReturnType<typeof useImageViewerGallery>;
  loadedSrc: string | null;
  failedSrc: string | null;
  onClose: () => void;
  onStageClick: (event: MouseEvent<HTMLDivElement>) => void;
  onLoadSrc: (src: string) => void;
  onErrorSrc: (src: string) => void;
};

export function ImageViewerStage({
  closeLabel,
  alt,
  shape,
  errorText,
  prevLabel,
  nextLabel,
  counterLabel,
  gallery,
  loadedSrc,
  failedSrc,
  onClose,
  onStageClick,
  onLoadSrc,
  onErrorSrc,
}: ImageViewerStageProps) {
  const activeItem = gallery.activeItem;

  return (
    <div
      onClick={onStageClick}
      onTouchStart={gallery.onTouchStart}
      onTouchEnd={gallery.onTouchEnd}
      className={joinClassNames(
        'relative flex h-full w-full items-center justify-center p-4 pt-[max(4rem,calc(env(safe-area-inset-top)+3.5rem))] pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))]',
        gallery.hasGallery
          ? 'pb-[max(4.5rem,calc(env(safe-area-inset-bottom)+4rem))] lg:px-20 lg:pb-[max(1rem,env(safe-area-inset-bottom))]'
          : 'pb-[max(1rem,env(safe-area-inset-bottom))]',
      )}
    >
      <IconButton
        aria-label={closeLabel}
        onClick={onClose}
        className="fixed top-[max(0.75rem,env(safe-area-inset-top))] right-[max(0.75rem,env(safe-area-inset-right))] z-10 border border-border-elevated bg-surface-elevated text-fg shadow-md hover:bg-surface-muted"
      >
        <XIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
      </IconButton>
      {gallery.hasGallery ? (
        <ImageViewerControls
          currentIndex={gallery.currentIndex}
          total={gallery.total}
          prevLabel={prevLabel}
          nextLabel={nextLabel}
          counterText={counterLabel(gallery.currentIndex + 1, gallery.total)}
          onPrev={() => gallery.stepGallery(-1)}
          onNext={() => gallery.stepGallery(1)}
        />
      ) : null}
      {activeItem !== null ? (
        <ImageViewerContent
          src={activeItem.src}
          alt={activeItem.alt ?? alt}
          shape={shape}
          hasGallery={gallery.hasGallery}
          errorText={errorText}
          isFailed={failedSrc === activeItem.src}
          isLoaded={loadedSrc === activeItem.src && failedSrc !== activeItem.src}
          onLoad={() => onLoadSrc(activeItem.src)}
          onError={() => onErrorSrc(activeItem.src)}
        />
      ) : null}
    </div>
  );
}
