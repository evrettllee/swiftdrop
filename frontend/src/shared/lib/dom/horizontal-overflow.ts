import type { CSSProperties } from 'react';

const SCROLL_EDGE_MARGIN_PX = 32;
const OVERFLOW_TOLERANCE_PX = 1;

export type HorizontalOverflowState = {
  left: boolean;
  right: boolean;
};

export type ScrollableContainerMetrics = {
  scrollWidth: number;
  clientWidth: number;
  scrollLeft: number;
};

export function getHorizontalFadeStyle({
  left,
  right,
}: HorizontalOverflowState): CSSProperties | undefined {
  if (!left && !right) {
    return undefined;
  }

  const start = left ? 'transparent, black 2rem' : 'black';
  const end = right ? 'black calc(100% - 2rem), transparent' : 'black';
  const gradient = `linear-gradient(to right, ${start}, ${end})`;

  return { maskImage: gradient, WebkitMaskImage: gradient };
}

export function getHorizontalOverflowState(
  container: ScrollableContainerMetrics,
): HorizontalOverflowState {
  const hasOverflow = container.scrollWidth > container.clientWidth + OVERFLOW_TOLERANCE_PX;

  return {
    left: hasOverflow && container.scrollLeft > OVERFLOW_TOLERANCE_PX,
    right:
      hasOverflow &&
      container.scrollLeft + container.clientWidth < container.scrollWidth - OVERFLOW_TOLERANCE_PX,
  };
}

export function scrollItemIntoHorizontalView(container: HTMLElement, item: HTMLElement): void {
  if (container.scrollWidth <= container.clientWidth + OVERFLOW_TOLERANCE_PX) {
    return;
  }

  const containerRect = container.getBoundingClientRect();
  const itemRect = item.getBoundingClientRect();
  const relativeLeft = itemRect.left - containerRect.left + container.scrollLeft;
  const relativeRight = itemRect.right - containerRect.left + container.scrollLeft;
  const visibleLeft = container.scrollLeft;
  const visibleRight = visibleLeft + container.clientWidth;

  if (relativeLeft < visibleLeft + SCROLL_EDGE_MARGIN_PX) {
    container.scrollLeft = Math.max(0, relativeLeft - SCROLL_EDGE_MARGIN_PX);
    return;
  }

  if (relativeRight > visibleRight - SCROLL_EDGE_MARGIN_PX) {
    const maxScrollLeft = container.scrollWidth - container.clientWidth;
    container.scrollLeft = Math.min(
      maxScrollLeft,
      relativeRight - container.clientWidth + SCROLL_EDGE_MARGIN_PX,
    );
  }
}
