import { type KeyboardEvent, type RefObject, useEffect, useRef, useState } from 'react';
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
import {
  type FitOverflowState,
  getFitFadeStyle,
  getFitOverflowState,
  scrollTabIntoView,
} from './tabs-overflow';

type TabsProps<TId extends string> = {
  tabs: TabItem<TId>[];
  value: TId;
  onChange: (id: TId) => void;
  label: string;
  idPrefix: string;
  layout?: TabsLayout;
  density?: TabsDensity;
};

const NO_FIT_OVERFLOW: FitOverflowState = { left: false, right: false };

function useFitHorizontalOverflow(
  listRef: RefObject<HTMLDivElement | null>,
  layout: TabsLayout,
  refreshKey: string,
): FitOverflowState {
  const [overflowState, setOverflowState] = useState<FitOverflowState>(NO_FIT_OVERFLOW);

  useEffect(() => {
    const tablist = listRef.current;

    if (tablist === null || layout !== 'fit') {
      setOverflowState(NO_FIT_OVERFLOW);
      return undefined;
    }

    const update = () => setOverflowState(getFitOverflowState(tablist));
    update();

    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null;
    observer?.observe(tablist);
    tablist.addEventListener('scroll', update, { passive: true });

    return () => {
      observer?.disconnect();
      tablist.removeEventListener('scroll', update);
    };
  }, [listRef, layout, refreshKey]);

  return overflowState;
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

  useEffect(() => {
    const tablist = listRef.current;
    const activeElement = document.getElementById(tabDomId(idPrefix, value));

    if (tablist !== null && activeElement !== null && layout === 'fit') {
      scrollTabIntoView(tablist, activeElement);
    }
  }, [idPrefix, layout, value]);

  const overflowState = useFitHorizontalOverflow(listRef, layout, refreshKey);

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
  const fadeStyle = layout === 'fit' ? getFitFadeStyle(overflowState) : undefined;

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
              scrollTabIntoView(listRef.current, event.currentTarget);
            }
          }}
        />
      ))}
    </div>
  );
}
