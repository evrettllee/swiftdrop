import { type MouseEvent, type ReactNode, useState } from 'react';
import { UI_TEXTS } from '@/shared/config';
import { useModalDialog } from '@/shared/ui/dialog';
import {
  IMAGE_VIEWER_SHAPE,
  type ImageViewerItem,
  type ImageViewerShape,
} from './image-viewer-presentation';
import { ImageViewerStage } from './ImageViewerStage';
import { useImageViewerGallery } from './useImageViewerGallery';

const DEFAULT_PREV_LABEL = 'Предыдущее фото';
const DEFAULT_NEXT_LABEL = 'Следующее фото';

type ImageViewerProps = {
  isOpen: boolean;
  src: string | null;
  alt: string;
  title: string;
  shape?: ImageViewerShape;
  items?: readonly ImageViewerItem[];
  initialIndex?: number;
  closeLabel?: string;
  prevLabel?: string;
  nextLabel?: string;
  counterLabel?: (current: number, total: number) => string;
  errorText: string;
  onClose: () => void;
};

function defaultCounterLabel(current: number, total: number): string {
  return `${current} из ${total}`;
}

export function ImageViewer({
  isOpen,
  src,
  alt,
  title,
  shape = IMAGE_VIEWER_SHAPE.ORIGINAL,
  items,
  initialIndex = 0,
  closeLabel = UI_TEXTS.CLOSE,
  prevLabel = DEFAULT_PREV_LABEL,
  nextLabel = DEFAULT_NEXT_LABEL,
  counterLabel = defaultCounterLabel,
  errorText,
  onClose,
}: ImageViewerProps): ReactNode {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const gallery = useImageViewerGallery(isOpen, src, alt, shape, items, initialIndex);

  function handleClose(): void {
    setFailedSrc(null);
    onClose();
  }

  const {
    ref,
    onClick,
    onClose: onNativeClose,
  } = useModalDialog(gallery.effectiveOpen, handleClose);

  function handleStageClick(event: MouseEvent<HTMLDivElement>): void {
    if (event.target === event.currentTarget) {
      handleClose();
    }
  }

  return (
    <dialog
      ref={ref}
      data-theme="dark"
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        handleClose();
      }}
      onClose={(event) => {
        event.stopPropagation();
        onNativeClose(event);
      }}
      onClick={(event) => {
        event.stopPropagation();
        onClick(event);
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-dvw max-w-none overflow-hidden border-0 bg-page p-0 text-fg backdrop:bg-transparent transition-opacity duration-200 starting:opacity-0 motion-reduce:transition-none"
    >
      <ImageViewerStage
        closeLabel={closeLabel}
        alt={alt}
        shape={shape}
        errorText={errorText}
        prevLabel={prevLabel}
        nextLabel={nextLabel}
        counterLabel={counterLabel}
        gallery={gallery}
        loadedSrc={loadedSrc}
        failedSrc={failedSrc}
        onClose={handleClose}
        onStageClick={handleStageClick}
        onLoadSrc={(loaded) => {
          setFailedSrc(null);
          setLoadedSrc(loaded);
        }}
        onErrorSrc={setFailedSrc}
      />
    </dialog>
  );
}
