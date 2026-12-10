import { type CSSProperties, type RefObject, useLayoutEffect, useState } from 'react';
import { POPOVER_ALIGN, type PopoverAlign } from './popover-align';

const PANEL_GAP_PX = 4;
const VIEWPORT_MARGIN_PX = 8;
const RESIZE_EVENT = 'resize';
const SCROLL_EVENT = 'scroll';

function verticalPlacement(
  trigger: Pick<DOMRect, 'top' | 'bottom'>,
  panelHeight: number,
  viewportHeight: number,
): { top: number; maxHeight: number } {
  const below = trigger.bottom + PANEL_GAP_PX;
  const spaceBelow = viewportHeight - below - VIEWPORT_MARGIN_PX;
  const spaceAbove = trigger.top - PANEL_GAP_PX - VIEWPORT_MARGIN_PX;

  if (panelHeight <= spaceBelow || spaceBelow >= spaceAbove) {
    return { top: below, maxHeight: spaceBelow };
  }

  return {
    top: trigger.top - PANEL_GAP_PX - Math.min(panelHeight, spaceAbove),
    maxHeight: spaceAbove,
  };
}

function horizontalPlacement(
  trigger: Pick<DOMRect, 'left' | 'right'>,
  viewportWidth: number,
  align: PopoverAlign,
  panelWidth?: number,
): CSSProperties {
  if (panelWidth === undefined || panelWidth <= 0) {
    return align === POPOVER_ALIGN.END
      ? { right: viewportWidth - trigger.right }
      : { left: trigger.left };
  }

  const maxWidth = Math.max(0, viewportWidth - VIEWPORT_MARGIN_PX * 2);
  const clampedWidth = Math.min(panelWidth, maxWidth);
  const maxOffset = Math.max(VIEWPORT_MARGIN_PX, viewportWidth - VIEWPORT_MARGIN_PX - clampedWidth);

  if (align === POPOVER_ALIGN.END) {
    const right = Math.min(Math.max(viewportWidth - trigger.right, VIEWPORT_MARGIN_PX), maxOffset);
    return { right, maxWidth };
  }

  const preferredLeft =
    trigger.left + clampedWidth <= viewportWidth - VIEWPORT_MARGIN_PX
      ? trigger.left
      : trigger.right - clampedWidth;

  return { left: Math.min(Math.max(preferredLeft, VIEWPORT_MARGIN_PX), maxOffset), maxWidth };
}

export function popoverPlacement(
  trigger: Pick<DOMRect, 'top' | 'bottom' | 'left' | 'right'>,
  panelHeight: number,
  viewport: { width: number; height: number },
  align: PopoverAlign,
  panelWidth?: number,
): CSSProperties {
  const vertical = verticalPlacement(trigger, panelHeight, viewport.height);
  const horizontal = horizontalPlacement(trigger, viewport.width, align, panelWidth);

  return { ...vertical, ...horizontal };
}

export function usePopoverPosition(
  isOpen: boolean,
  align: PopoverAlign,
  triggerRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
): CSSProperties | null {
  const [position, setPosition] = useState<CSSProperties | null>(null);

  useLayoutEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    function place(): void {
      const trigger = triggerRef.current;
      const panel = panelRef.current;

      if (trigger !== null && panel !== null) {
        const viewport = {
          width: document.documentElement.clientWidth,
          height: window.innerHeight,
        };
        setPosition(
          popoverPlacement(
            trigger.getBoundingClientRect(),
            panel.offsetHeight - panel.clientHeight + panel.scrollHeight,
            viewport,
            align,
            panel.offsetWidth,
          ),
        );
      }
    }

    place();
    window.addEventListener(RESIZE_EVENT, place);
    window.addEventListener(SCROLL_EVENT, place, true);

    return () => {
      window.removeEventListener(RESIZE_EVENT, place);
      window.removeEventListener(SCROLL_EVENT, place, true);
    };
  }, [isOpen, align, triggerRef, panelRef]);

  return isOpen ? position : null;
}
