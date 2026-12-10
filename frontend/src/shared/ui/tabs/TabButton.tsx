import type { FocusEvent } from 'react';
import { COLOR_TRANSITION_CLASS } from '@/shared/config';
import { formatCount } from '@/shared/lib/format';
import {
  panelDomId,
  TAB_COUNT_PADDING_CLASSES,
  TAB_DENSITY_CLASSES,
  TAB_FOCUS_CLASS,
  TAB_LAYOUT_CLASSES,
  type TabItem,
  type TabsDensity,
  type TabsLayout,
  tabDomId,
} from './tabs-navigation';

function getTabStateClasses(isActive: boolean, isDisabled: boolean): string {
  if (isDisabled) {
    return 'cursor-not-allowed border-transparent text-fg-muted';
  }

  return isActive
    ? 'border-accent font-semibold text-accent'
    : 'border-transparent text-fg-secondary hover:text-fg';
}

function getCountBadgeClasses(isActive: boolean, isDisabled: boolean): string {
  if (isDisabled) {
    return 'bg-field text-fg-muted';
  }

  return isActive ? 'bg-accent-soft text-accent' : 'bg-field text-fg-secondary';
}

type TabButtonProps<TId extends string> = {
  tab: TabItem<TId>;
  idPrefix: string;
  layout: TabsLayout;
  density: TabsDensity;
  isActive: boolean;
  isFocusable: boolean;
  onSelect: (id: TId) => void;
  onTabFocus: (event: FocusEvent<HTMLButtonElement>) => void;
};

export function TabButton<TId extends string>({
  tab,
  idPrefix,
  layout,
  density,
  isActive,
  isFocusable,
  onSelect,
  onTabFocus,
}: TabButtonProps<TId>) {
  const isDisabled = tab.disabled === true;

  return (
    <button
      id={tabDomId(idPrefix, tab.id)}
      type="button"
      role="tab"
      disabled={isDisabled}
      aria-disabled={isDisabled || undefined}
      aria-selected={isActive}
      aria-controls={panelDomId(idPrefix, tab.id)}
      tabIndex={isFocusable ? 0 : -1}
      onClick={() => {
        if (!isDisabled) {
          onSelect(tab.id);
        }
      }}
      onFocus={onTabFocus}
      className={`inline-flex h-11 items-center whitespace-nowrap border-b-2 ${TAB_FOCUS_CLASS} ${TAB_DENSITY_CLASSES[density]} ${COLOR_TRANSITION_CLASS} ${TAB_LAYOUT_CLASSES[layout]} ${getTabStateClasses(isActive, isDisabled)}`}
    >
      {tab.label}
      {tab.count !== undefined && tab.count !== null ? (
        <span
          className={`rounded-full py-0.5 text-caption tabular-nums ${TAB_COUNT_PADDING_CLASSES[density]} ${getCountBadgeClasses(isActive, isDisabled)}`}
        >
          {formatCount(tab.count)}
        </span>
      ) : null}
    </button>
  );
}
