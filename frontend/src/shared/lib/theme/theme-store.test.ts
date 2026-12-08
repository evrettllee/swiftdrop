import { expect, test } from '@playwright/test';
import { THEME, THEME_STORAGE_KEY, useThemeStore } from './index';

function installMemoryEnvironment() {
  const storage = new Map<string, string>();
  const prevStorage = globalThis.localStorage;
  const prevDocument = globalThis.document;
  const dataset: Record<string, string> = {};

  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      },
    },
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { documentElement: { dataset } },
  });

  return () => {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: prevStorage });
    Object.defineProperty(globalThis, 'document', { configurable: true, value: prevDocument });
  };
}

test('should apply theme immediately via setTheme and persist in localStorage', () => {
  const restore = installMemoryEnvironment();
  try {
    useThemeStore.getState().setTheme(THEME.DARK);
    expect(useThemeStore.getState().theme).toBe(THEME.DARK);
    expect(globalThis.localStorage.getItem(THEME_STORAGE_KEY)).toBe(THEME.DARK);
    expect(globalThis.document.documentElement.dataset.theme).toBe(THEME.DARK);

    useThemeStore.getState().setTheme(THEME.LIGHT);
    expect(useThemeStore.getState().theme).toBe(THEME.LIGHT);
    expect(globalThis.localStorage.getItem(THEME_STORAGE_KEY)).toBe(THEME.LIGHT);
    expect(globalThis.document.documentElement.dataset.theme).toBe(THEME.LIGHT);
  } finally {
    restore();
  }
});
