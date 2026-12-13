import { expect, test } from '@playwright/test';
import { getNavItemClass, NAV_BADGE_VARIANT, NAV_VARIANT } from './nav-item';

test('should return distinct active and idle classes for expanded, collapsed, and bottom nav items', () => {
  const expandedActive = getNavItemClass(NAV_VARIANT.SIDEBAR, true);
  const expandedIdle = getNavItemClass(NAV_VARIANT.SIDEBAR, false);
  const collapsedActive = getNavItemClass(NAV_VARIANT.SIDEBAR_COLLAPSED, true);
  const collapsedIdle = getNavItemClass(NAV_VARIANT.SIDEBAR_COLLAPSED, false);
  const bottomActive = getNavItemClass(NAV_VARIANT.BOTTOM, true);

  expect(expandedActive).toContain('bg-selected text-accent');
  expect(expandedActive).toContain('gap-3');
  expect(expandedIdle).toContain('text-fg hover:bg-surface-muted');

  expect(collapsedActive).toContain('size-11 justify-center');
  expect(collapsedActive).toContain('bg-selected text-accent');
  expect(collapsedIdle).toContain('size-11 justify-center');
  expect(collapsedIdle).toContain('text-fg hover:bg-surface-muted');

  expect(bottomActive).toContain('h-16 flex-col');
  expect(bottomActive).toContain('bg-selected text-accent');
  expect(NAV_BADGE_VARIANT.COUNT).toBe('count');
  expect(NAV_BADGE_VARIANT.DOT).toBe('dot');
});
