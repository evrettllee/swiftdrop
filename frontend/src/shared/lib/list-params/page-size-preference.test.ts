import { expect, test } from '@playwright/test';
import { DEFAULT_LIST_PAGE_SIZE, LIST_COLLECTION, parseListPageSize } from '@/shared/config';
import { normalizePageNumber, totalPagesOf } from './page-bounds';
import {
  pageSizeStorageKey,
  readPageSizePreference,
  writePageSizePreference,
} from './page-size-preference';

function installMemoryStorage(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));
  const prevWindowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const localStorageMock = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };

  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: localStorageMock,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    },
  });

  const restore = () => {
    if (prevWindowDescriptor === undefined) {
      Reflect.deleteProperty(globalThis, 'window');
    } else {
      Object.defineProperty(globalThis, 'window', prevWindowDescriptor);
    }
  };

  return { store, restore };
}

test('should validate supported page sizes and reject arbitrary values', () => {
  expect(parseListPageSize(20)).toBe(20);
  expect(parseListPageSize('50')).toBe(50);
  expect(parseListPageSize(' 100 ')).toBe(100);
  expect(parseListPageSize('10')).toBeNull();
  expect(parseListPageSize('20px')).toBeNull();
  expect(parseListPageSize('')).toBeNull();
  expect(parseListPageSize(null)).toBeNull();
});

test('should persist per user and collection and fall back when invalid or unauthenticated', () => {
  const { store, restore } = installMemoryStorage({
    [pageSizeStorageKey(7, LIST_COLLECTION.CLIENT_ORDERS)]: '999',
  });
  try {
    expect(readPageSizePreference(null, LIST_COLLECTION.CLIENT_ORDERS)).toBe(
      DEFAULT_LIST_PAGE_SIZE,
    );
    expect(readPageSizePreference(7, LIST_COLLECTION.CLIENT_ORDERS)).toBe(DEFAULT_LIST_PAGE_SIZE);

    writePageSizePreference(7, LIST_COLLECTION.CLIENT_ORDERS, 50);
    writePageSizePreference(7, LIST_COLLECTION.COURIER_HISTORY, 100);
    writePageSizePreference(8, LIST_COLLECTION.CLIENT_ORDERS, 100);
    writePageSizePreference(null, LIST_COLLECTION.CLIENT_ORDERS, 100);

    expect(readPageSizePreference(7, LIST_COLLECTION.CLIENT_ORDERS)).toBe(50);
    expect(readPageSizePreference(7, LIST_COLLECTION.COURIER_HISTORY)).toBe(100);
    expect(readPageSizePreference(8, LIST_COLLECTION.CLIENT_ORDERS)).toBe(100);
    expect(store.size).toBe(3);
  } finally {
    restore();
  }
});

test('should normalize page numbers against empty and shrunken totals', () => {
  expect(totalPagesOf(0, 20)).toBe(1);
  expect(totalPagesOf(21, 20)).toBe(2);
  expect(normalizePageNumber(5, 0, 20)).toBe(1);
  expect(normalizePageNumber(5, 25, 20)).toBe(2);
  expect(normalizePageNumber(0, 25, 20)).toBe(1);
  expect(normalizePageNumber(2, 50, 20)).toBe(2);
});
