import { ImageIcon } from '@phosphor-icons/react';
import { memo, useState } from 'react';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';

type ChatAttachmentVariant = 'single' | 'grid';

type ChatAttachmentImageProps = {
  src: string;
  alt: string;
  openLabel: string;
  errorText: string;
  retryLabel: string;
  variant?: ChatAttachmentVariant;
  onOpen?: (src: string) => void;
};

type LoadState = {
  source: string;
  attempt: number;
  status: 'loading' | 'loaded' | 'error';
};

function AttachmentErrorFallback({
  isGrid,
  errorText,
  retryLabel,
  onRetry,
}: {
  isGrid: boolean;
  errorText: string;
  retryLabel: string;
  onRetry: () => void;
}) {
  return (
    <div
      className={joinClassNames(
        'flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-surface-muted text-center',
        isGrid ? 'aspect-square w-full gap-1.5 p-2' : 'w-60 max-w-full gap-2 px-4 py-5 lg:w-72',
      )}
    >
      <ImageIcon
        size={isGrid ? ICON_SIZE.MEDIUM : ICON_SIZE.LARGE}
        weight={ICON_WEIGHT}
        aria-hidden="true"
        className="text-fg-secondary"
      />
      {isGrid ? null : <span className="text-small text-fg-secondary">{errorText}</span>}
      <Button type="button" variant="secondary" size="compact" onClick={onRetry}>
        {retryLabel}
      </Button>
    </div>
  );
}

export const ChatAttachmentImage = memo(function ChatAttachmentImage({
  src,
  alt,
  openLabel,
  errorText,
  retryLabel,
  variant = 'single',
  onOpen,
}: ChatAttachmentImageProps) {
  const [state, setState] = useState<LoadState>({ source: src, attempt: 0, status: 'loading' });

  if (state.source !== src) {
    setState({ source: src, attempt: 0, status: 'loading' });
  }

  const effectiveStatus = state.source === src ? state.status : 'loading';
  const effectiveAttempt = state.source === src ? state.attempt : 0;
  const separator = src.includes('?') ? '&' : '?';
  const renderSrc = effectiveAttempt === 0 ? src : `${src}${separator}retry=${effectiveAttempt}`;
  const isGrid = variant === 'grid';

  if (effectiveStatus === 'error') {
    return (
      <AttachmentErrorFallback
        isGrid={isGrid}
        errorText={errorText}
        retryLabel={retryLabel}
        onRetry={() =>
          setState((current) => ({
            source: src,
            attempt: (current.source === src ? current.attempt : 0) + 1,
            status: 'loading',
          }))
        }
      />
    );
  }

  const isLoaded = effectiveStatus === 'loaded';
  const image = (
    <img
      src={renderSrc}
      alt={alt}
      draggable={false}
      onLoad={() => setState({ source: src, attempt: effectiveAttempt, status: 'loaded' })}
      onError={() => setState({ source: src, attempt: effectiveAttempt, status: 'error' })}
      className={joinClassNames(
        'block rounded-lg transition-opacity duration-150',
        isGrid ? 'size-full object-cover' : 'max-h-80 w-auto max-w-full object-contain lg:max-w-72',
        isLoaded ? 'opacity-100' : 'pointer-events-none absolute inset-0 h-full w-full opacity-0',
      )}
    />
  );

  return (
    <div
      className={joinClassNames(
        'relative overflow-hidden rounded-lg bg-surface-muted',
        isGrid ? 'aspect-square w-full' : 'max-w-full',
      )}
    >
      {isLoaded ? null : (
        <Skeleton
          className={isGrid ? 'size-full rounded-lg' : 'h-44 w-60 max-w-full rounded-lg lg:w-72'}
        />
      )}
      {isLoaded ? (
        <button
          type="button"
          aria-label={openLabel}
          onClick={() => onOpen?.(renderSrc)}
          className={joinClassNames(
            'block cursor-zoom-in overflow-hidden rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
            isGrid ? 'size-full' : 'max-w-full',
          )}
        >
          {image}
        </button>
      ) : (
        image
      )}
    </div>
  );
});
