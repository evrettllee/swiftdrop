import { expect, test } from '@playwright/test';
import { getHorizontalFadeStyle, getHorizontalOverflowState } from '@/shared/lib/dom';
import { getFocusableTabId, getTargetTabIndex, type NavigableTab } from './tabs-navigation';

const MIXED_TABS: readonly NavigableTab<'all' | 'active' | 'done' | 'archived'>[] = [
  { id: 'all', disabled: true },
  { id: 'active' },
  { id: 'done', disabled: true },
  { id: 'archived' },
];

test('should skip disabled tabs during arrow, Home, and End navigation', () => {
  expect(getTargetTabIndex(MIXED_TABS, 1, 'ArrowRight')).toBe(3);
  expect(getTargetTabIndex(MIXED_TABS, 3, 'ArrowRight')).toBe(1);
  expect(getTargetTabIndex(MIXED_TABS, 1, 'ArrowLeft')).toBe(3);
  expect(getTargetTabIndex(MIXED_TABS, 3, 'ArrowLeft')).toBe(1);
  expect(getTargetTabIndex(MIXED_TABS, 3, 'Home')).toBe(1);
  expect(getTargetTabIndex(MIXED_TABS, 1, 'End')).toBe(3);
  expect(getTargetTabIndex(MIXED_TABS, 1, 'Enter')).toBeNull();
});

test('should return null when every tab is disabled', () => {
  const allDisabled: readonly NavigableTab<'a' | 'b'>[] = [
    { id: 'a', disabled: true },
    { id: 'b', disabled: true },
  ];

  expect(getTargetTabIndex(allDisabled, 0, 'ArrowRight')).toBeNull();
  expect(getTargetTabIndex(allDisabled, 0, 'Home')).toBeNull();
  expect(getFocusableTabId(allDisabled, 'a')).toBeNull();
});

test('should pick the first enabled tab as focusable fallback when active tab is disabled', () => {
  expect(getFocusableTabId(MIXED_TABS, 'all')).toBe('active');
  expect(getFocusableTabId(MIXED_TABS, 'archived')).toBe('archived');
});

test('should compute fit tab overflow edges and directional fade masks cleanly', () => {
  expect(
    getHorizontalFadeStyle(
      getHorizontalOverflowState({ scrollWidth: 300, clientWidth: 300, scrollLeft: 0 }),
    ),
  ).toBeUndefined();
  expect(
    getHorizontalFadeStyle(
      getHorizontalOverflowState({ scrollWidth: 500, clientWidth: 300, scrollLeft: 0 }),
    ),
  )?.toEqual({
    maskImage: 'linear-gradient(to right, black, black calc(100% - 2rem), transparent)',
    WebkitMaskImage: 'linear-gradient(to right, black, black calc(100% - 2rem), transparent)',
  });
  expect(
    getHorizontalFadeStyle(
      getHorizontalOverflowState({ scrollWidth: 500, clientWidth: 300, scrollLeft: 200 }),
    ),
  )?.toEqual({
    maskImage: 'linear-gradient(to right, transparent, black 2rem, black)',
    WebkitMaskImage: 'linear-gradient(to right, transparent, black 2rem, black)',
  });
  expect(
    getHorizontalFadeStyle(
      getHorizontalOverflowState({ scrollWidth: 500, clientWidth: 300, scrollLeft: 80 }),
    ),
  )?.toEqual({
    maskImage:
      'linear-gradient(to right, transparent, black 2rem, black calc(100% - 2rem), transparent)',
    WebkitMaskImage:
      'linear-gradient(to right, transparent, black 2rem, black calc(100% - 2rem), transparent)',
  });
});
