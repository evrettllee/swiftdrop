import { type KeyboardEvent, type RefObject, useEffect, useRef, useState } from 'react';
import { TabButton } from './TabButton';
import {
  FIT_GAP_CLASSES,
  FIT_RIGHT_FADE_STYLE,
  getFocusableTabId,
  getTargetTabIndex,
  hasHorizontalRightOverflow,
  LIST_LAYOUT_CLASSES,
  scrollTabIntoView,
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

function useFitRightOverflow(
  listRef: RefObject<HTMLDivElement | null>,
  layout: TabsLayout,
  refreshKey: string,
): boolean {
  const [hasRightOverflow, setHasRightOverflow] = useState(false);

  useEffect(() => {
    const tablist = listRef.current;

    if (tablist === null || layout !== 'fit') {
      setHasRightOverflow(false);
      return undefined;
    }

    const update = () => setHasRightOverflow(hasHorizontalRightOverflow(tablist));
    update();

    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null;
    observer?.observe(tablist);
    tablist.addEventListener('scroll', update, { passive: true });

    return () => {
      observer?.disconnect();
      tablist.removeEventListener('scroll', update);
    };
  }, [listRef, layout, refreshKey]);

  return hasRightOverflow;
}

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
  const hasRightOverflow = useFitRightOverflow(listRef, layout, refreshKey);

  useEffect(() => {
    const tablist = listRef.current;
    const activeElement = document.getElementById(tabDomId(idPrefix, value));

    if (tablist !== null && activeElement !== null && layout === 'fit') {
      scrollTabIntoView(tablist, activeElement);
    }
  }, [idPrefix, layout, value]);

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
        scrollTabIntoView(listRef.current, targetElement);
      }

      targetElement.focus({ preventScroll: true });
    }
  }

  const listGap = layout === 'fit' ? FIT_GAP_CLASSES[density] : '';
  const rightFadeStyle = layout === 'fit' && hasRightOverflow ? FIT_RIGHT_FADE_STYLE : undefined;

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      onKeyDown={handleKeyDown}
      style={rightFadeStyle}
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
              scrollTabIntoView(listRef.current, event.currentTarget);
            }
          }}
        />
      ))}
    </div>
  );
}
