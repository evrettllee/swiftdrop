import { XIcon } from '@phosphor-icons/react';
import { type MouseEvent, type ReactNode, useState } from 'react';
import { ICON_SIZE, ICON_WEIGHT, UI_TEXTS } from '@/shared/config';
import { useModalDialog } from '@/shared/ui/dialog';
import { IconButton } from '@/shared/ui/icon-button';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { Skeleton } from '@/shared/ui/skeleton';
import {
  getImageViewerPresentation,
  IMAGE_VIEWER_SHAPE,
  type ImageViewerShape,
} from './image-viewer-presentation';

type ImageViewerProps = {
  isOpen: boolean;
  src: string | null;
  alt: string;
  title: string;
  shape?: ImageViewerShape;
  closeLabel?: string;
  errorText: string;
  onClose: () => void;
};

type ViewerBodyProps = {
  src: string;
  alt: string;
  shape: ImageViewerShape;
  errorText: string;
  isLoaded: boolean;
  isFailed: boolean;
  onLoad: () => void;
  onError: () => void;
};

function ImageViewerContent({
  src,
  alt,
  shape,
  errorText,
  isLoaded,
  isFailed,
  onLoad,
  onError,
}: ViewerBodyProps): ReactNode {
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

  const presentation = getImageViewerPresentation(shape, isLoaded);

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

export function ImageViewer({
  isOpen,
  src,
  alt,
  title,
  shape = IMAGE_VIEWER_SHAPE.ORIGINAL,
  closeLabel = UI_TEXTS.CLOSE,
  errorText,
  onClose,
}: ImageViewerProps): ReactNode {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const hasSrc = src !== null && src !== '';
  const effectiveOpen = isOpen && hasSrc;

  function handleClose(): void {
    setFailedSrc(null);
    onClose();
  }

  const { ref, onClick } = useModalDialog(effectiveOpen, handleClose);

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
        handleClose();
      }}
      onClose={handleClose}
      onClick={onClick}
      className="fixed inset-0 m-0 h-dvh max-h-none w-dvw max-w-none overflow-hidden border-0 bg-page p-0 text-fg backdrop:bg-transparent transition-opacity duration-200 starting:opacity-0 motion-reduce:transition-none"
    >
      <div
        onClick={handleStageClick}
        className="relative flex h-full w-full items-center justify-center p-4 pt-[max(4rem,calc(env(safe-area-inset-top)+3.5rem))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))]"
      >
        <IconButton
          aria-label={closeLabel}
          onClick={handleClose}
          className="fixed top-[max(0.75rem,env(safe-area-inset-top))] right-[max(0.75rem,env(safe-area-inset-right))] z-10 border border-border-elevated bg-surface-elevated text-fg shadow-md hover:bg-surface-muted"
        >
          <XIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
        </IconButton>
        {hasSrc ? (
          <ImageViewerContent
            src={src}
            alt={alt}
            shape={shape}
            errorText={errorText}
            isFailed={failedSrc === src}
            isLoaded={loadedSrc === src && failedSrc !== src}
            onLoad={() => {
              setFailedSrc(null);
              setLoadedSrc(src);
            }}
            onError={() => setFailedSrc(src)}
          />
        ) : null}
      </div>
    </dialog>
  );
}
