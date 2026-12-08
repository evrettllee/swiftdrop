import { expect, test } from '@playwright/test';
import {
  readStoredSidebarCollapsed,
  SIDEBAR_STORAGE_KEY,
  useSidebarStore,
  writeStoredSidebarCollapsed,
} from './sidebar-store';

function installMemoryStorage(initial: Record<string, string> = {}): Map<string, string> {
  const map = new Map(Object.entries(initial));

  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => {
        map.set(key, value);
      },
      removeItem: (key: string) => {
        map.delete(key);
      },
    },
  });

  return map;
}

test('should default to expanded when nothing is stored or storage is invalid', () => {
  installMemoryStorage();
  expect(readStoredSidebarCollapsed()).toBe(false);

  installMemoryStorage({ [SIDEBAR_STORAGE_KEY]: 'unexpected-value' });
  expect(readStoredSidebarCollapsed()).toBe(false);
});

test('should read collapsed state when true is stored in localStorage', () => {
  installMemoryStorage({ [SIDEBAR_STORAGE_KEY]: 'true' });
  expect(readStoredSidebarCollapsed()).toBe(true);

  installMemoryStorage({ [SIDEBAR_STORAGE_KEY]: 'false' });
  expect(readStoredSidebarCollapsed()).toBe(false);
});

test('should toggle collapsed state and persist changes to localStorage', () => {
  const storage = installMemoryStorage();
  useSidebarStore.setState({ isCollapsed: false });

  useSidebarStore.getState().toggleCollapsed();
  expect(useSidebarStore.getState().isCollapsed).toBe(true);
  expect(storage.get(SIDEBAR_STORAGE_KEY)).toBe('true');

  useSidebarStore.getState().toggleCollapsed();
  expect(useSidebarStore.getState().isCollapsed).toBe(false);
  expect(storage.get(SIDEBAR_STORAGE_KEY)).toBe('false');
});

test('should ignore storage errors gracefully in private mode', () => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: () => {
        throw new Error('Blocked');
      },
      setItem: () => {
        throw new Error('Blocked');
      },
    },
  });

  expect(readStoredSidebarCollapsed()).toBe(false);
  expect(() => writeStoredSidebarCollapsed(true)).not.toThrow();

  useSidebarStore.setState({ isCollapsed: false });
  useSidebarStore.getState().setCollapsed(true);
  expect(useSidebarStore.getState().isCollapsed).toBe(true);
});
