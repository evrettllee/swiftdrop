import { type KeyboardEvent, useEffect, useRef } from 'react';
import {
  getHorizontalFadeStyle,
  scrollItemIntoHorizontalView,
  useHorizontalOverflow,
} from '@/shared/lib/dom';
import { TabButton } from './TabButton';
import {
  FIT_GAP_CLASSES,
  getFocusableTabId,
  getTargetTabIndex,
  LIST_LAYOUT_CLASSES,
  type TabItem,
  type TabsDensity,
  type TabsLayout,
  tabDomId,
} from './tabs-navigation';

type TabsProps<TId extends string> = {
  tabs: TabItem<TId>[];
  value: TId;
  onChange: (id: TId) => void;
  label: string;
  idPrefix: string;
  layout?: TabsLayout;
  density?: TabsDensity;
};

export function Tabs<TId extends string>({
  tabs,
  value,
  onChange,
  label,
  idPrefix,
  layout = 'fill',
  density = 'default',
}: TabsProps<TId>) {
  const listRef = useRef<HTMLDivElement>(null);
  const focusableTabId = getFocusableTabId(tabs, value);
  const refreshKey = `${density}:${value}:${tabs.map((tab) => `${tab.id}:${tab.count ?? ''}`).join(',')}`;

  useEffect(() => {
    const tablist = listRef.current;
    const activeElement = document.getElementById(tabDomId(idPrefix, value));

    if (tablist !== null && activeElement !== null && layout === 'fit') {
      scrollItemIntoHorizontalView(tablist, activeElement);
    }
  }, [idPrefix, layout, value]);

  const overflowState = useHorizontalOverflow(listRef, layout === 'fit', refreshKey);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    const current = tabs.findIndex((tab) => tab.id === value);
    const targetIndex = getTargetTabIndex(tabs, current, event.key);

    if (targetIndex === null) {
      return;
    }

    event.preventDefault();
    const target = tabs[targetIndex];
    onChange(target.id);
    const targetElement = document.getElementById(tabDomId(idPrefix, target.id));

    if (targetElement !== null) {
      if (listRef.current !== null && layout === 'fit') {
        scrollItemIntoHorizontalView(listRef.current, targetElement);
      }

      targetElement.focus({ preventScroll: true });
    }
  }

  const listGap = layout === 'fit' ? FIT_GAP_CLASSES[density] : '';
  const fadeStyle = layout === 'fit' ? getHorizontalFadeStyle(overflowState) : undefined;

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      onKeyDown={handleKeyDown}
      style={fadeStyle}
      className={`flex ${LIST_LAYOUT_CLASSES[layout]} ${listGap}`}
    >
      {tabs.map((tab) => (
        <TabButton
          key={tab.id}
          tab={tab}
          idPrefix={idPrefix}
          layout={layout}
          density={density}
          isActive={tab.id === value}
          isFocusable={tab.id === focusableTabId}
          onSelect={onChange}
          onTabFocus={(event) => {
            if (listRef.current !== null && layout === 'fit') {
              scrollItemIntoHorizontalView(listRef.current, event.currentTarget);
            }
          }}
        />
      ))}
    </div>
  );
}
