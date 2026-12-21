import { type MouseEvent, type SyntheticEvent, useEffect, useLayoutEffect, useRef } from 'react';
import { useBodyScrollLock } from '@/shared/lib/dom';
import { handleDialogTabKey } from './dialog-focus';

export function shouldHandleNativeDialogClose(
  isCurrentTarget: boolean,
  isOpen: boolean,
  isElementOpen: boolean,
): boolean {
  return isCurrentTarget && isOpen && !isElementOpen;
}

export function useModalDialog(isOpen: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current;

    if (dialog === null) {
      return;
    }

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  useEffect(() => {
    const dialog = ref.current;

    if (dialog === null || !isOpen) {
      return undefined;
    }

    const onKeyDown = (event: KeyboardEvent) => handleDialogTabKey(event, dialog);
    dialog.addEventListener('keydown', onKeyDown);

    return () => {
      dialog.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  useBodyScrollLock(isOpen);

  function onClick(event: MouseEvent<HTMLDialogElement>): void {
    if (event.target === event.currentTarget) {
      onClose();
    }
  }

  function onNativeClose(event: SyntheticEvent<HTMLDialogElement>): void {
    if (
      shouldHandleNativeDialogClose(
        event.target === event.currentTarget,
        isOpen,
        event.currentTarget.open,
      )
    ) {
      onClose();
    }
  }

  return { ref, onClick, onClose: onNativeClose };
}
