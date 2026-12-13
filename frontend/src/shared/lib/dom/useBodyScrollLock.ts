import { useEffect } from 'react';
import { createBodyScrollLockManager } from './body-scroll-lock';

const bodyScrollLockManager = createBodyScrollLockManager();

export function useBodyScrollLock(isLocked: boolean): void {
  useEffect(() => {
    if (!isLocked) {
      return undefined;
    }

    return bodyScrollLockManager.acquire(document.body);
  }, [isLocked]);
}
