import { useEffect, useEffectEvent } from 'react';
import { PAGE_CLOCK, useDeadlineRefresh } from '@/shared/lib/clock';

const EXPIRED_REFRESH_INTERVAL_MS = 10_000;

export function useExpiredOrderRefresh(
  refreshDeadline: Date | null,
  expiryDeadline: Date | null,
  isSearching: boolean,
  onRefresh: () => void,
): void {
  useDeadlineRefresh(refreshDeadline, onRefresh);
  const trigger = useEffectEvent(onRefresh);
  const expiryMs = expiryDeadline?.getTime() ?? null;

  useEffect(() => {
    if (!isSearching || expiryMs === null) {
      return undefined;
    }

    let retryInterval: number | null = null;
    const waitMs = Math.max(0, expiryMs - PAGE_CLOCK.now()) + EXPIRED_REFRESH_INTERVAL_MS;
    const startTimer = PAGE_CLOCK.setTimeout(() => {
      if (document.visibilityState !== 'hidden') {
        trigger();
      }
      retryInterval = window.setInterval(() => {
        if (document.visibilityState !== 'hidden') {
          trigger();
        }
      }, EXPIRED_REFRESH_INTERVAL_MS);
    }, waitMs);

    return () => {
      PAGE_CLOCK.clearTimeout(startTimer);
      if (retryInterval !== null) {
        window.clearInterval(retryInterval);
      }
    };
  }, [isSearching, expiryMs]);
}
