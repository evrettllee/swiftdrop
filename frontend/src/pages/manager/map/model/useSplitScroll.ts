import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';

export function useSplitScroll(isActive: boolean, deps: readonly unknown[]) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const scrollTopRef = useRef(0);
  const key = useMemo(() => JSON.stringify(deps), [deps]);
  const previousKeyRef = useRef(key);

  useLayoutEffect(() => {
    if (previousKeyRef.current !== key) {
      previousKeyRef.current = key;
      scrollTopRef.current = 0;
    }

    if (isActive && scrollRef.current !== null) {
      scrollRef.current.scrollTop = scrollTopRef.current;
    }
  }, [isActive, key]);

  const onScroll = useCallback((top: number) => {
    scrollTopRef.current = top;
  }, []);

  return { scrollRef, onScroll };
}
