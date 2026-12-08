import { type RefObject, useEffect, useLayoutEffect, useState } from 'react';
import {
  calculateSuggestionsPosition,
  getDialogActionsTop,
  getSuggestionsPortalTarget,
  type SuggestionsPlacement,
  VIEWPORT_MARGIN_PX,
} from './suggestions-placement';

export type SuggestionsPositionState = SuggestionsPlacement & {
  portalTarget: Element | null;
};

const RESIZE_EVENT = 'resize';
const SCROLL_EVENT = 'scroll';
const TRANSITION_END_EVENT = 'transitionend';
const POINTER_DOWN_EVENT = 'pointerdown';

function isSamePosition(
  left: SuggestionsPositionState | null,
  right: SuggestionsPositionState,
): boolean {
  return (
    left !== null &&
    left.top === right.top &&
    left.left === right.left &&
    left.width === right.width &&
    left.maxHeight === right.maxHeight &&
    left.direction === right.direction &&
    left.portalTarget === right.portalTarget
  );
}

function measurePosition(anchor: HTMLElement, panel: HTMLElement): SuggestionsPositionState {
  const anchorRect = anchor.getBoundingClientRect();
  const viewport = {
    width: document.documentElement.clientWidth,
    height: window.innerHeight,
  };
  const clampedWidth = Math.min(
    anchorRect.width,
    Math.max(0, viewport.width - VIEWPORT_MARGIN_PX * 2),
  );
  panel.style.width = `${clampedWidth}px`;
  const borderHeight = panel.offsetHeight - panel.clientHeight;

  return {
    ...calculateSuggestionsPosition({
      anchor: anchorRect,
      panelHeight: panel.scrollHeight + borderHeight,
      viewport,
      actionsTop: getDialogActionsTop(anchor),
    }),
    portalTarget: getSuggestionsPortalTarget(anchor),
  };
}

export function useSuggestionsPosition(
  isOpen: boolean,
  contentKey: string,
  anchorRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
): SuggestionsPositionState | null {
  const [position, setPosition] = useState<SuggestionsPositionState | null>(null);
  const currentPortalTarget = position?.portalTarget ?? null;

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const panel = panelRef.current;
    if (!isOpen || anchor === null || panel === null) {
      return undefined;
    }

    const portalTarget = getSuggestionsPortalTarget(anchor);
    const place = (): void => {
      const next = measurePosition(anchor, panel);
      setPosition((current) => (isSamePosition(current, next) ? current : next));
    };

    place();
    window.addEventListener(RESIZE_EVENT, place);
    window.addEventListener(SCROLL_EVENT, place, { capture: true, passive: true });
    portalTarget?.addEventListener(TRANSITION_END_EVENT, place);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    observer?.observe(anchor);
    observer?.observe(panel);

    return () => {
      window.removeEventListener(RESIZE_EVENT, place);
      window.removeEventListener(SCROLL_EVENT, place, { capture: true });
      portalTarget?.removeEventListener(TRANSITION_END_EVENT, place);
      observer?.disconnect();
    };
  }, [isOpen, currentPortalTarget, contentKey, anchorRef, panelRef]);

  return isOpen ? position : null;
}

export function useOutsidePointerClose(
  isOpen: boolean,
  anchorRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
  onClose: () => void,
): void {
  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    function handlePointerDown(event: PointerEvent): void {
      const { target } = event;
      if (
        target instanceof Node &&
        !anchorRef.current?.contains(target) &&
        !panelRef.current?.contains(target)
      ) {
        onClose();
      }
    }

    document.addEventListener(POINTER_DOWN_EVENT, handlePointerDown);
    return () => document.removeEventListener(POINTER_DOWN_EVENT, handlePointerDown);
  }, [isOpen, anchorRef, panelRef, onClose]);
}
