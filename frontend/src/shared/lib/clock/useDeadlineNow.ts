import { useEffect, useState } from 'react';
import { PAGE_CLOCK } from './clock';
import { startDeadlineTicks } from './countdown';

function parseTimestampKey(key: string): number[] {
  return key === '' ? [] : key.split(',').map(Number);
}

export function useDeadlineNow(deadlines: readonly (Date | null | undefined)[]): number {
  const [, setTicks] = useState(0);
  const key = deadlines
    .map((date) => date?.getTime() ?? null)
    .filter((ms): ms is number => ms !== null && Number.isFinite(ms))
    .join(',');

  useEffect(() => {
    const timestamps = parseTimestampKey(key);

    if (timestamps.length === 0) {
      return undefined;
    }

    const tick = () => setTicks((count) => count + 1);
    let stopTicks = startDeadlineTicks(PAGE_CLOCK, timestamps, tick);

    function handleResume(): void {
      if (document.visibilityState === 'hidden') {
        return;
      }

      stopTicks();
      tick();
      stopTicks = startDeadlineTicks(PAGE_CLOCK, timestamps, tick);
    }

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('focus', handleResume);

    return () => {
      stopTicks();
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('focus', handleResume);
    };
  }, [key]);

  return PAGE_CLOCK.now();
}
