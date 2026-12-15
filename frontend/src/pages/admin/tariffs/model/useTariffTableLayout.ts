import { type RefObject, useLayoutEffect, useRef, useState } from 'react';

export const INLINE_EDIT_MIN_WIDTH = 1240;
const TABLE_CARD_PADDING_X = 16;

type TariffTableLayout = {
  containerRef: RefObject<HTMLDivElement | null>;
  isCompactEdit: boolean;
  viewportWidth: number;
};

export function useTariffTableLayout(): TariffTableLayout {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(0);

  useLayoutEffect(() => {
    const element = containerRef.current;

    if (element === null) {
      return undefined;
    }

    function measure(): void {
      if (element === null || element.clientWidth === 0) {
        return;
      }

      setContainerWidth(element.clientWidth);
    }

    measure();

    if (typeof ResizeObserver === 'undefined') {
      return undefined;
    }

    const observer = new ResizeObserver(measure);
    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  const isCompactEdit = containerWidth > 0 && containerWidth < INLINE_EDIT_MIN_WIDTH;
  const viewportWidth = Math.max(0, containerWidth - TABLE_CARD_PADDING_X);

  return { containerRef, isCompactEdit, viewportWidth };
}
