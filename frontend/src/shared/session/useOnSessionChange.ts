import { useEffect, useRef } from 'react';
import { useAuthStore } from './session-store';

export function useOnSessionChange(onSessionChange: () => void): void {
  const sessionEpoch = useAuthStore((state) => state.sessionEpoch);
  const prevEpochRef = useRef(sessionEpoch);
  const callbackRef = useRef(onSessionChange);

  useEffect(() => {
    callbackRef.current = onSessionChange;
  });

  useEffect(() => {
    if (prevEpochRef.current !== sessionEpoch) {
      prevEpochRef.current = sessionEpoch;
      callbackRef.current();
    }
  }, [sessionEpoch]);
}
