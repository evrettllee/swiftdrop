import { useEffect, useEffectEvent, useRef } from 'react';
import { PAGE_CLOCK } from './clock';

const MAX_TIMEOUT_MS = 2_147_483_647;
const DEADLINE_LEEWAY_MS = 250;

export function earliestDeadlineOf(dates: readonly (Date | null | undefined)[]): Date | null {
  let earliestMs: number | null = null;

  for (const date of dates) {
    if (date != null) {
      const time = date.getTime();

      if (earliestMs === null || time < earliestMs) {
        earliestMs = time;
      }
    }
  }

  return earliestMs === null ? null : new Date(earliestMs);
}

export function useDeadlineRefresh(expireAt: Date | null, onExpired: () => void): void {
  const expireAtMs = expireAt?.getTime() ?? null;
  const firedForMs = useRef<number | null>(null);
  const trigger = useEffectEvent(onExpired);

  useEffect(() => {
    if (expireAtMs === null || firedForMs.current === expireAtMs) {
      return undefined;
    }

    const remaining = expireAtMs - PAGE_CLOCK.now() + DEADLINE_LEEWAY_MS;
    const delayMs = Math.min(MAX_TIMEOUT_MS, Math.max(0, remaining));
    const timer = window.setTimeout(() => {
      firedForMs.current = expireAtMs;
      trigger();
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [expireAtMs]);
}
