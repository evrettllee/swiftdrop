import { useCallback, useEffect, useRef, useState } from 'react';
import { claimQuickViewSlot, releaseQuickViewSlot } from './quick-view-singleton';

export function useQuickViewState(avatarUrl: string | null, participantKey: string | undefined) {
  const [isOpen, setIsOpen] = useState(false);
  const [isViewerOpen, setIsViewerOpen] = useState(false);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const prevAvatarRef = useRef(avatarUrl);
  const prevKeyRef = useRef(participantKey);

  const closeAll = useCallback(() => {
    setIsViewerOpen(false);
    setIsOpen(false);
  }, []);

  const setOpen = useCallback(
    (next: boolean) => {
      if (next) {
        claimQuickViewSlot(closeAll);
      } else {
        setIsViewerOpen(false);
        releaseQuickViewSlot(closeAll);
      }
      setIsOpen(next);
    },
    [closeAll],
  );

  useEffect(() => () => releaseQuickViewSlot(closeAll), [closeAll]);

  useEffect(() => {
    if (prevAvatarRef.current !== avatarUrl) {
      prevAvatarRef.current = avatarUrl;
      setIsViewerOpen(false);
    }
  }, [avatarUrl]);

  useEffect(() => {
    if (prevKeyRef.current !== participantKey) {
      prevKeyRef.current = participantKey;
      setIsViewerOpen(false);
      setIsOpen(false);
      releaseQuickViewSlot(closeAll);
    }
  }, [participantKey, closeAll]);

  const resolvedAvatar =
    avatarUrl !== null && avatarUrl !== '' && failedSrc !== avatarUrl ? avatarUrl : null;

  return {
    isOpen,
    isViewerOpen,
    resolvedAvatar,
    setOpen,
    closeAll,
    openViewer: () => setIsViewerOpen(true),
    closeViewer: () => setIsViewerOpen(false),
    markAvatarFailed: () => setFailedSrc(avatarUrl),
  };
}
