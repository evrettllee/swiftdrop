import { useEffect, useEffectEvent } from 'react';
import { getCurrentCapturedPoint } from '../lib/geolocation';
import { watchDevicePosition } from '../lib/watch-position';
import type { CapturedPoint } from './location-state';

type PositionWatchHandlers = {
  onPosition: (captured: CapturedPoint) => void;
  onDenied: () => void;
  onTick: () => void;
};

export function usePositionWatch(
  isActive: boolean,
  intervalMs: number,
  { onPosition, onDenied, onTick }: PositionWatchHandlers,
): void {
  const handlePosition = useEffectEvent(onPosition);
  const handleDenied = useEffectEvent(onDenied);
  const handleTick = useEffectEvent(onTick);

  useEffect(() => {
    if (!isActive || !('geolocation' in navigator)) {
      return undefined;
    }

    let isCancelled = false;
    let hasWatchFix = false;

    const stopWatch = watchDevicePosition({
      onPosition: (captured) => {
        hasWatchFix = true;
        handlePosition(captured);
      },
      onDenied: () => handleDenied(),
    });

    void getCurrentCapturedPoint().then((result) => {
      if (!isCancelled && !hasWatchFix && typeof result !== 'string') {
        handlePosition(result);
      }
    });

    const timer = window.setInterval(() => handleTick(), intervalMs);

    return () => {
      isCancelled = true;
      stopWatch();
      window.clearInterval(timer);
    };
  }, [isActive, intervalMs]);
}
