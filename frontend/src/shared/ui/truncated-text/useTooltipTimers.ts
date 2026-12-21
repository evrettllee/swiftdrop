import { useCallback, useEffect, useMemo, useRef } from 'react';

export function useTooltipTimers() {
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const clearOpen = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
  }, []);

  const clearClose = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const clearAll = useCallback(() => {
    clearOpen();
    clearClose();
  }, [clearClose, clearOpen]);

  const scheduleOpen = useCallback(
    (callback: () => void, delayMs: number) => {
      clearClose();
      clearOpen();
      openTimerRef.current = window.setTimeout(callback, delayMs);
    },
    [clearClose, clearOpen],
  );

  const scheduleClose = useCallback(
    (callback: () => void, delayMs: number) => {
      clearOpen();
      clearClose();
      closeTimerRef.current = window.setTimeout(callback, delayMs);
    },
    [clearClose, clearOpen],
  );

  useEffect(() => clearAll, [clearAll]);

  return useMemo(
    () => ({ clearClose, clearAll, scheduleOpen, scheduleClose }),
    [clearAll, clearClose, scheduleClose, scheduleOpen],
  );
}
