import { type RefObject, useEffect, useState } from 'react';
import { getHorizontalOverflowState, type HorizontalOverflowState } from './horizontal-overflow';

const NO_OVERFLOW: HorizontalOverflowState = { left: false, right: false };

export function useHorizontalOverflow(
  containerRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  refreshKey: string,
): HorizontalOverflowState {
  const [overflowState, setOverflowState] = useState<HorizontalOverflowState>(NO_OVERFLOW);

  useEffect(() => {
    const container = containerRef.current;

    if (container === null || !enabled) {
      setOverflowState(NO_OVERFLOW);
      return undefined;
    }

    const update = (): void => {
      const next = getHorizontalOverflowState(container);
      setOverflowState((prev) =>
        prev.left === next.left && prev.right === next.right ? prev : next,
      );
    };
    update();

    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null;
    observer?.observe(container);
    container.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });

    return () => {
      observer?.disconnect();
      container.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [containerRef, enabled, refreshKey]);

  return overflowState;
}
