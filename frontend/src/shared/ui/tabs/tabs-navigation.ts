import type { CSSProperties } from 'react';
import { ID_PART } from '@/shared/config';

const TAB_KEYS = {
  NEXT: 'ArrowRight',
  PREVIOUS: 'ArrowLeft',
  FIRST: 'Home',
  LAST: 'End',
} as const;

const SCROLL_EDGE_MARGIN_PX = 32;
const OVERFLOW_TOLERANCE_PX = 1;

export type TabItem<TId extends string> = {
  id: TId;
  label: string;
  count?: number | null;
  disabled?: boolean;
};

export type TabsLayout = 'fill' | 'fit';
export type TabsDensity = 'default' | 'compact';

export const LIST_LAYOUT_CLASSES: Record<TabsLayout, string> = {
  fill: 'border-b border-border',
  fit: 'relative min-w-0 overflow-x-auto overflow-y-hidden shadow-[inset_0_-1px_0_var(--color-border)] [scrollbar-width:none]',
};

export const FIT_GAP_CLASSES: Record<TabsDensity, string> = {
  default: 'gap-6',
  compact: 'gap-2.5',
};

export const TAB_DENSITY_CLASSES: Record<TabsDensity, string> = {
  default: 'gap-2 text-body',
  compact: 'gap-1 text-small',
};

export const TAB_LAYOUT_CLASSES: Record<TabsLayout, string> = {
  fill: '-mb-px flex-1 justify-center px-2',
  fit: 'shrink-0',
};

export const TAB_FOCUS_CLASS =
  'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent';

export const FIT_RIGHT_FADE_STYLE: CSSProperties = {
  maskImage: 'linear-gradient(to right, black calc(100% - 2rem), transparent)',
  WebkitMaskImage: 'linear-gradient(to right, black calc(100% - 2rem), transparent)',
};

export const tabDomId = (prefix: string, id: string): string => `${prefix}-${ID_PART.TAB}-${id}`;
export const panelDomId = (prefix: string, id: string): string =>
  `${prefix}-${ID_PART.PANEL}-${id}`;

export type NavigableTab<TId extends string> = {
  id: TId;
  disabled?: boolean;
};

function isEnabled<TId extends string>(tab: NavigableTab<TId> | undefined): boolean {
  return tab !== undefined && tab.disabled !== true;
}

function findEdgeEnabledIndex<TId extends string>(
  tabs: readonly NavigableTab<TId>[],
  fromEnd: boolean,
): number | null {
  for (let offset = 0; offset < tabs.length; offset += 1) {
    const index = fromEnd ? tabs.length - 1 - offset : offset;

    if (isEnabled(tabs[index])) {
      return index;
    }
  }

  return null;
}

function findStepEnabledIndex<TId extends string>(
  tabs: readonly NavigableTab<TId>[],
  currentIndex: number,
  step: 1 | -1,
): number | null {
  if (tabs.length === 0) {
    return null;
  }

  const start = currentIndex < 0 ? (step === 1 ? -1 : 0) : currentIndex;

  for (let offset = 1; offset <= tabs.length; offset += 1) {
    const index = (((start + offset * step) % tabs.length) + tabs.length) % tabs.length;

    if (isEnabled(tabs[index])) {
      return index;
    }
  }

  return null;
}

export function getTargetTabIndex<TId extends string>(
  tabs: readonly NavigableTab<TId>[],
  currentIndex: number,
  key: string,
): number | null {
  if (key === TAB_KEYS.NEXT) {
    return findStepEnabledIndex(tabs, currentIndex, 1);
  }

  if (key === TAB_KEYS.PREVIOUS) {
    return findStepEnabledIndex(tabs, currentIndex, -1);
  }

  if (key === TAB_KEYS.FIRST) {
    return findEdgeEnabledIndex(tabs, false);
  }

  if (key === TAB_KEYS.LAST) {
    return findEdgeEnabledIndex(tabs, true);
  }

  return null;
}

export function getFocusableTabId<TId extends string>(
  tabs: readonly NavigableTab<TId>[],
  activeId: TId,
): TId | null {
  const activeTab = tabs.find((tab) => tab.id === activeId);

  if (isEnabled(activeTab)) {
    return activeId;
  }

  const fallbackIndex = findEdgeEnabledIndex(tabs, false);

  return fallbackIndex === null ? null : tabs[fallbackIndex].id;
}

export function hasHorizontalRightOverflow(tablist: HTMLElement): boolean {
  return (
    tablist.scrollWidth > tablist.clientWidth + OVERFLOW_TOLERANCE_PX &&
    tablist.scrollLeft + tablist.clientWidth < tablist.scrollWidth - OVERFLOW_TOLERANCE_PX
  );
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
