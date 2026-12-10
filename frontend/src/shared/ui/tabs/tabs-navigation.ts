import { ID_PART } from '@/shared/config';

const TAB_KEYS = {
  NEXT: 'ArrowRight',
  PREVIOUS: 'ArrowLeft',
  FIRST: 'Home',
  LAST: 'End',
} as const;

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
  compact: 'gap-1.5',
};

export const TAB_DENSITY_CLASSES: Record<TabsDensity, string> = {
  default: 'gap-2 text-body',
  compact: 'gap-1 text-small',
};

export const TAB_COUNT_PADDING_CLASSES: Record<TabsDensity, string> = {
  default: 'px-2',
  compact: 'px-1.5',
};

export const TAB_LAYOUT_CLASSES: Record<TabsLayout, string> = {
  fill: '-mb-px flex-1 justify-center px-2',
  fit: 'shrink-0',
};

export const TAB_FOCUS_CLASS =
  'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent';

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
