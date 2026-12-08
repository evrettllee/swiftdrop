import { useEffect, useState } from 'react';
import { COOLDOWN_TICK_MS } from '../config/verification';
import { getCooldownSeconds } from './verification-helpers';

export function useCooldownSeconds(cooldownUntilMs: number | null): number {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (cooldownUntilMs === null || cooldownUntilMs <= Date.now()) {
      return;
    }

    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);

      if (current >= cooldownUntilMs) {
        window.clearInterval(timer);
      }
    }, COOLDOWN_TICK_MS);

    return () => window.clearInterval(timer);
  }, [cooldownUntilMs]);

  return getCooldownSeconds(cooldownUntilMs, nowMs);
}
