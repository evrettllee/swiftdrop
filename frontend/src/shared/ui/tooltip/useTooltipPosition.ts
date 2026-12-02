import { type RefObject, useLayoutEffect, useState } from 'react';
import { getTooltipPortalTarget, tooltipPlacement } from './tooltip-placement';

const RESIZE_EVENT = 'resize';
const SCROLL_EVENT = 'scroll';

export type TooltipPlacementState = {
  top: number;
  left: number;
  portalTarget: Element;
};

export function useTooltipPosition(
  isOpen: boolean,
  content: string,
  triggerRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
): TooltipPlacementState | null {
  const [placement, setPlacement] = useState<TooltipPlacementState | null>(null);

  useLayoutEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    function update(): void {
      const trigger = triggerRef.current;
      const panel = panelRef.current;

      if (trigger === null || panel === null) {
        return;
      }

      const coords = tooltipPlacement(
        trigger.getBoundingClientRect(),
        { width: panel.offsetWidth, height: panel.offsetHeight },
        { width: document.documentElement.clientWidth, height: window.innerHeight },
      );

      setPlacement({
        ...coords,
        portalTarget: getTooltipPortalTarget(trigger, document.body),
      });
    }

    update();
    window.addEventListener(RESIZE_EVENT, update);
    window.addEventListener(SCROLL_EVENT, update, { capture: true, passive: true });

    return () => {
      window.removeEventListener(RESIZE_EVENT, update);
      window.removeEventListener(SCROLL_EVENT, update, { capture: true });
    };
  }, [isOpen, content, triggerRef, panelRef]);

  return isOpen ? placement : null;
}
