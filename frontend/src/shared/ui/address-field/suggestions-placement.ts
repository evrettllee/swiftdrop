export type SuggestionsAnchorRect = Pick<DOMRect, 'top' | 'bottom' | 'left' | 'width'>;
export type SuggestionsViewport = { width: number; height: number };

export const SUGGESTIONS_PLACEMENT = {
  TOP: 'top',
  BOTTOM: 'bottom',
} as const;

export type SuggestionsDirection =
  (typeof SUGGESTIONS_PLACEMENT)[keyof typeof SUGGESTIONS_PLACEMENT];

export type SuggestionsPlacement = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  direction: SuggestionsDirection;
};

const SUGGESTIONS_GAP_PX = 4;
export const VIEWPORT_MARGIN_PX = 8;
const MAX_SUGGESTIONS_HEIGHT_PX = 288;
const OPEN_DIALOG_SELECTOR = 'dialog[open]';
const DIALOG_ACTIONS_SELECTOR = '[data-dialog-actions]';

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

export function getSuggestionsPortalTarget(anchor: Element | null): Element | null {
  return anchor?.closest(OPEN_DIALOG_SELECTOR) ?? null;
}

export function getDialogActionsTop(anchor: Element | null): number | null {
  const dialog = anchor?.closest(OPEN_DIALOG_SELECTOR);
  const actions = dialog?.querySelector(DIALOG_ACTIONS_SELECTOR);
  return actions ? actions.getBoundingClientRect().top : null;
}

export function calculateSuggestionsPosition(params: {
  anchor: SuggestionsAnchorRect;
  panelHeight: number;
  viewport: SuggestionsViewport;
  actionsTop?: number | null;
}): SuggestionsPlacement {
  const { anchor, panelHeight, viewport, actionsTop = null } = params;
  const maxWidth = Math.max(0, viewport.width - VIEWPORT_MARGIN_PX * 2);
  const width = Math.min(anchor.width, maxWidth);
  const left = clamp(anchor.left, VIEWPORT_MARGIN_PX, viewport.width - VIEWPORT_MARGIN_PX - width);

  const viewportBottomLimit = viewport.height - VIEWPORT_MARGIN_PX;
  const bottomLimit =
    actionsTop !== null && actionsTop > anchor.bottom
      ? Math.min(viewportBottomLimit, actionsTop - SUGGESTIONS_GAP_PX)
      : viewportBottomLimit;

  const spaceBelow = Math.max(0, bottomLimit - (anchor.bottom + SUGGESTIONS_GAP_PX));
  const spaceAbove = Math.max(0, anchor.top - SUGGESTIONS_GAP_PX - VIEWPORT_MARGIN_PX);
  const desiredHeight = Math.min(panelHeight, MAX_SUGGESTIONS_HEIGHT_PX);

  if (desiredHeight <= spaceBelow || spaceBelow >= spaceAbove) {
    return {
      top: anchor.bottom + SUGGESTIONS_GAP_PX,
      left,
      width,
      maxHeight: Math.min(MAX_SUGGESTIONS_HEIGHT_PX, spaceBelow),
      direction: SUGGESTIONS_PLACEMENT.BOTTOM,
    };
  }

  const maxHeight = Math.min(MAX_SUGGESTIONS_HEIGHT_PX, spaceAbove);
  const renderedHeight = Math.min(panelHeight, maxHeight);

  return {
    top: Math.max(VIEWPORT_MARGIN_PX, anchor.top - SUGGESTIONS_GAP_PX - renderedHeight),
    left,
    width,
    maxHeight,
    direction: SUGGESTIONS_PLACEMENT.TOP,
  };
}
