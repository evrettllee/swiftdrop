import type { CSSProperties } from 'react';

const SCROLL_EDGE_MARGIN_PX = 32;
const OVERFLOW_TOLERANCE_PX = 1;

export type FitOverflowState = {
  left: boolean;
  right: boolean;
};

export function getFitFadeStyle({ left, right }: FitOverflowState): CSSProperties | undefined {
  if (!left && !right) {
    return undefined;
  }

  const start = left ? 'transparent, black 2rem' : 'black';
  const end = right ? 'black calc(100% - 2rem), transparent' : 'black';
  const gradient = `linear-gradient(to right, ${start}, ${end})`;

  return { maskImage: gradient, WebkitMaskImage: gradient };
}

export function getFitOverflowState(tablist: {
  scrollWidth: number;
  clientWidth: number;
  scrollLeft: number;
}): FitOverflowState {
  const hasOverflow = tablist.scrollWidth > tablist.clientWidth + OVERFLOW_TOLERANCE_PX;

  return {
    left: hasOverflow && tablist.scrollLeft > OVERFLOW_TOLERANCE_PX,
    right:
      hasOverflow &&
      tablist.scrollLeft + tablist.clientWidth < tablist.scrollWidth - OVERFLOW_TOLERANCE_PX,
  };
}

export function scrollTabIntoView(tablist: HTMLElement, tabElement: HTMLElement): void {
  if (tablist.scrollWidth <= tablist.clientWidth + OVERFLOW_TOLERANCE_PX) {
    return;
  }

  const listRect = tablist.getBoundingClientRect();
  const tabRect = tabElement.getBoundingClientRect();
  const relativeLeft = tabRect.left - listRect.left + tablist.scrollLeft;
  const relativeRight = tabRect.right - listRect.left + tablist.scrollLeft;
  const visibleLeft = tablist.scrollLeft;
  const visibleRight = visibleLeft + tablist.clientWidth;

  if (relativeLeft < visibleLeft + SCROLL_EDGE_MARGIN_PX) {
    tablist.scrollLeft = Math.max(0, relativeLeft - SCROLL_EDGE_MARGIN_PX);
    return;
  }

  if (relativeRight > visibleRight - SCROLL_EDGE_MARGIN_PX) {
    const maxScrollLeft = tablist.scrollWidth - tablist.clientWidth;
    tablist.scrollLeft = Math.min(
      maxScrollLeft,
      relativeRight - tablist.clientWidth + SCROLL_EDGE_MARGIN_PX,
    );
  }
}
