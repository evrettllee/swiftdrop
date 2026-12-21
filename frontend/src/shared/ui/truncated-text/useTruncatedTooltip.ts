import { type RefObject, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { getTooltipPortalTarget, tooltipTextPlacement } from '@/shared/ui/tooltip';
import { isNonTouchPointer, TOOLTIP_CLOSE_DELAY_MS, TOOLTIP_OPEN_DELAY_MS } from './overflow';
import { useInteractiveAncestor, useTooltipEscape } from './useTooltipListeners';
import { useTooltipTimers } from './useTooltipTimers';

export type TruncatedTooltipPlacement = {
  top: number;
  left: number;
  portalTarget: Element;
};

type UseTruncatedTooltipOptions<T extends HTMLElement> = {
  text: string;
  triggerRef: RefObject<T | null>;
  panelRef: RefObject<HTMLElement | null>;
  measureOverflow: (element: T) => boolean;
};

export type TruncatedTooltipState = {
  isOpen: boolean;
  placement: TruncatedTooltipPlacement | null;
  onTriggerPointerEnter: (pointerType: string) => void;
  onTriggerPointerLeave: () => void;
  onTriggerPointerDown: () => void;
  onPanelPointerEnter: () => void;
  onPanelPointerLeave: () => void;
  closeNow: () => void;
};

function computeNextPlacement(trigger: HTMLElement, panel: HTMLElement): TruncatedTooltipPlacement {
  const coords = tooltipTextPlacement(
    trigger.getBoundingClientRect(),
    { width: panel.offsetWidth, height: panel.offsetHeight },
    { width: document.documentElement.clientWidth, height: window.innerHeight },
  );

  return { ...coords, portalTarget: getTooltipPortalTarget(trigger, document.body) };
}

function isSamePlacement(
  prev: TruncatedTooltipPlacement | null,
  next: TruncatedTooltipPlacement,
): boolean {
  return (
    prev !== null &&
    prev.top === next.top &&
    prev.left === next.left &&
    prev.portalTarget === next.portalTarget
  );
}

function useTooltipPlacement<T extends HTMLElement>(
  isOpen: boolean,
  options: UseTruncatedTooltipOptions<T>,
  measureRef: RefObject<(element: T) => boolean>,
  closeNow: () => void,
): TruncatedTooltipPlacement | null {
  const { text, triggerRef, panelRef } = options;
  const [placement, setPlacement] = useState<TruncatedTooltipPlacement | null>(null);

  useLayoutEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    function update(): void {
      const trigger = triggerRef.current;
      const panel = panelRef.current;
      if (trigger === null || text === '' || !measureRef.current(trigger)) {
        closeNow();
        return;
      }
      if (panel === null) {
        return;
      }
      const next = computeNextPlacement(trigger, panel);
      setPlacement((prev) => (isSamePlacement(prev, next) ? prev : next));
    }

    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, { capture: true, passive: true });
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, { capture: true });
    };
  }, [closeNow, isOpen, measureRef, panelRef, text, triggerRef]);

  return isOpen ? placement : null;
}

export function useTruncatedTooltip<T extends HTMLElement>(
  options: UseTruncatedTooltipOptions<T>,
): TruncatedTooltipState {
  const { text, triggerRef, measureOverflow } = options;
  const [isOpen, setIsOpen] = useState(false);
  const timers = useTooltipTimers();
  const measureRef = useRef(measureOverflow);

  useLayoutEffect(() => {
    measureRef.current = measureOverflow;
  }, [measureOverflow]);

  const closeNow = useCallback(() => {
    timers.clearAll();
    setIsOpen(false);
  }, [timers]);
  const openIfOverflowing = useCallback((): void => {
    const trigger = triggerRef.current;
    if (trigger !== null && text !== '' && measureRef.current(trigger)) {
      setIsOpen(true);
    }
  }, [text, triggerRef]);
  const onTriggerPointerEnter = useCallback(
    (pointerType: string) => {
      if (isNonTouchPointer(pointerType)) {
        timers.scheduleOpen(openIfOverflowing, TOOLTIP_OPEN_DELAY_MS);
      }
    },
    [openIfOverflowing, timers],
  );
  const onTriggerPointerLeave = useCallback(
    () => timers.scheduleClose(closeNow, TOOLTIP_CLOSE_DELAY_MS),
    [closeNow, timers],
  );
  const onPanelPointerEnter = useCallback(() => timers.clearClose(), [timers]);
  const placement = useTooltipPlacement(isOpen, options, measureRef, closeNow);

  useTooltipEscape(isOpen, closeNow);
  useInteractiveAncestor(triggerRef, openIfOverflowing, closeNow);

  return {
    isOpen,
    placement,
    onTriggerPointerEnter,
    onTriggerPointerLeave,
    onTriggerPointerDown: closeNow,
    onPanelPointerEnter,
    onPanelPointerLeave: onTriggerPointerLeave,
    closeNow,
  };
}
