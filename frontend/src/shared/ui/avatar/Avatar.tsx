import { useState } from 'react';
import { joinClassNames } from '@/shared/lib/class-names';

const SIZE_CLASSES = {
  large: 'size-14 text-heading-sm',
  medium: 'size-10 text-small',
  small: 'size-8 text-caption',
} as const;

const TONE_CLASSES = {
  primary: 'bg-primary text-on-primary',
  muted: 'bg-field text-fg-secondary',
} as const;

type AvatarProps = {
  initials: string;
  src?: string | null;
  alt?: string;
  size?: keyof typeof SIZE_CLASSES;
  tone?: keyof typeof TONE_CLASSES;
  onImageLoad?: () => void;
  onImageError?: () => void;
};

export function Avatar({
  initials,
  src = null,
  alt,
  size = 'medium',
  tone = 'primary',
  onImageLoad,
  onImageError,
}: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const resolvedSrc = src !== null && src !== '' && failedSrc !== src ? src : null;
  const isDecorative = alt === undefined || alt === '';

  return (
    <span
      aria-hidden={isDecorative ? true : undefined}
      className={joinClassNames(
        'relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full font-semibold',
        resolvedSrc === null ? TONE_CLASSES[tone] : 'bg-surface',
        SIZE_CLASSES[size],
      )}
    >
      {resolvedSrc === null ? (
        initials
      ) : (
        <>
          <img
            src={resolvedSrc}
            alt={alt ?? ''}
            onLoad={onImageLoad}
            onError={() => {
              setFailedSrc(resolvedSrc);
              onImageError?.();
            }}
            className="size-full object-cover"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-fg/15"
          />
        </>
      )}
    </span>
  );
}
