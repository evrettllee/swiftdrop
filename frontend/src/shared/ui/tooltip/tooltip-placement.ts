export type TriggerRect = Pick<DOMRect, 'top' | 'bottom' | 'left' | 'right' | 'width' | 'height'>;

export type PanelSize = {
  width: number;
  height: number;
};

export type ViewportSize = {
  width: number;
  height: number;
};

export type TooltipCoordinates = {
  top: number;
  left: number;
};

const TOOLTIP_GAP_PX = 10;
const VIEWPORT_MARGIN_PX = 8;
const OPEN_DIALOG_SELECTOR = 'dialog[open]';

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

export function tooltipPlacement(
  trigger: TriggerRect,
  panel: PanelSize,
  viewport: ViewportSize,
): TooltipCoordinates {
  const rightSide = trigger.right + TOOLTIP_GAP_PX;
  const maxLeft = viewport.width - VIEWPORT_MARGIN_PX - panel.width;
  let left = rightSide;

  if (rightSide > maxLeft) {
    const leftSide = trigger.left - TOOLTIP_GAP_PX - panel.width;
    left =
      leftSide >= VIEWPORT_MARGIN_PX ? leftSide : clamp(rightSide, VIEWPORT_MARGIN_PX, maxLeft);
  }

  const centeredTop = trigger.top + trigger.height / 2 - panel.height / 2;
  const maxTop = viewport.height - VIEWPORT_MARGIN_PX - panel.height;

  return {
    top: clamp(centeredTop, VIEWPORT_MARGIN_PX, maxTop),
    left,
  };
}

export function getTooltipPortalTarget(trigger: Element | null, fallback: Element): Element {
  return trigger?.closest(OPEN_DIALOG_SELECTOR) ?? fallback;
}
