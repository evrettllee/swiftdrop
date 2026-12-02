import { useState } from 'react';
import { Button } from '@/shared/ui/button';
import { Dialog } from '@/shared/ui/dialog';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { Skeleton } from '@/shared/ui/skeleton';
import { AVATAR_TEXTS } from '../config/avatar';

type AvatarViewerDialogProps = {
  isOpen: boolean;
  avatarUrl: string | null;
  onClose: () => void;
};

export function AvatarViewerDialog({ isOpen, avatarUrl, onClose }: AvatarViewerDialogProps) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const hasSrc = avatarUrl !== null && avatarUrl !== '';
  const effectiveOpen = isOpen && hasSrc;
  const isFailed = hasSrc && failedSrc === avatarUrl;
  const isLoaded = hasSrc && loadedSrc === avatarUrl && !isFailed;

  return (
    <Dialog
      width="large"
      isOpen={effectiveOpen}
      onClose={onClose}
      title={AVATAR_TEXTS.VIEW_DIALOG_TITLE}
      actions={
        <Button variant="secondary" onClick={onClose}>
          {AVATAR_TEXTS.CLOSE_VIEW}
        </Button>
      }
    >
      {hasSrc ? (
        isFailed ? (
          <InlineAlert variant="error">{AVATAR_TEXTS.VIEW_LOAD_ERROR}</InlineAlert>
        ) : (
          <div className="relative mx-auto flex aspect-square w-full max-w-[512px] items-center justify-center overflow-hidden rounded-lg bg-surface-muted ring-1 ring-inset ring-fg/15">
            {isLoaded ? null : <Skeleton className="absolute inset-0 size-full rounded-none" />}
            <img
              src={avatarUrl}
              alt={AVATAR_TEXTS.VIEW_ALT}
              onLoad={() => {
                setFailedSrc(null);
                setLoadedSrc(avatarUrl);
              }}
              onError={() => setFailedSrc(avatarUrl)}
              className="max-h-full max-w-full object-contain"
            />
          </div>
        )
      ) : null}
    </Dialog>
  );
}
