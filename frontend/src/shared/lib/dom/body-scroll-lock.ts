import { SCROLL_LOCK_OVERFLOW } from '@/shared/config';

export type ScrollLockTarget = {
  style: {
    overflow: string;
  };
};

export type BodyScrollLockManager = {
  acquire: (target: ScrollLockTarget) => () => void;
};

export function createBodyScrollLockManager(): BodyScrollLockManager {
  let activeCount = 0;
  let initialOverflow = '';
  let lockedTarget: ScrollLockTarget | null = null;

  return {
    acquire: (target: ScrollLockTarget) => {
      if (activeCount === 0) {
        lockedTarget = target;
        initialOverflow = target.style.overflow;
        target.style.overflow = SCROLL_LOCK_OVERFLOW;
      }

      activeCount += 1;
      let released = false;

      return () => {
        if (released) {
          return;
        }

        released = true;
        activeCount = Math.max(0, activeCount - 1);

        if (activeCount === 0 && lockedTarget !== null) {
          lockedTarget.style.overflow = initialOverflow;
          initialOverflow = '';
          lockedTarget = null;
        }
      };
    },
  };
}
