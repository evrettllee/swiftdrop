import { useEffect, useEffectEvent } from 'react';
import { DOM_EVENT } from '@/shared/config';

const TAB_RESUME_COOLDOWN_MS = 1000;

export function useTabResume(onResume: () => void, isEnabled = true): void {
  const handleResume = useEffectEvent(onResume);

  useEffect(() => {
    if (!isEnabled || typeof document === 'undefined' || typeof window === 'undefined') {
      return undefined;
    }

    let wasHidden = document.hidden;
    let lastResumeAt = 0;

    const trigger = () => {
      const now = Date.now();
      if (now - lastResumeAt < TAB_RESUME_COOLDOWN_MS) {
        return;
      }
      lastResumeAt = now;
      handleResume();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        wasHidden = true;
      } else if (wasHidden) {
        wasHidden = false;
        trigger();
      }
    };

    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        wasHidden = false;
        trigger();
      }
    };

    document.addEventListener(DOM_EVENT.VISIBILITY_CHANGE, onVisibilityChange);
    window.addEventListener('pageshow', onPageShow);

    return () => {
      document.removeEventListener(DOM_EVENT.VISIBILITY_CHANGE, onVisibilityChange);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [isEnabled]);
}
