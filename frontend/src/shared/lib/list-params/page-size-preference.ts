import {
  DEFAULT_LIST_PAGE_SIZE,
  DOM_EVENT,
  type ListCollection,
  type ListPageSize,
  parseListPageSize,
} from '@/shared/config';

const STORAGE_PREFIX = 'swiftdrop:page-size:v1:';
const listeners = new Set<() => void>();
let isWindowBound = false;

export function pageSizeStorageKey(userId: number, collection: ListCollection): string {
  return `${STORAGE_PREFIX}${userId}:${collection}`;
}

export function readPageSizePreference(
  userId: number | null,
  collection: ListCollection,
): ListPageSize {
  if (userId === null || typeof window === 'undefined') {
    return DEFAULT_LIST_PAGE_SIZE;
  }

  try {
    const raw = window.localStorage.getItem(pageSizeStorageKey(userId, collection));

    return parseListPageSize(raw) ?? DEFAULT_LIST_PAGE_SIZE;
  } catch {
    return DEFAULT_LIST_PAGE_SIZE;
  }
}

export function writePageSizePreference(
  userId: number | null,
  collection: ListCollection,
  size: ListPageSize,
): void {
  if (userId === null || typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.setItem(pageSizeStorageKey(userId, collection), String(size));
  } catch {
    return;
  }

  listeners.forEach((listener) => listener());
}

function handleStorageEvent(event: StorageEvent): void {
  if (event.key === null || event.key.startsWith(STORAGE_PREFIX)) {
    listeners.forEach((listener) => listener());
  }
}

export function subscribePageSizePreference(listener: () => void): () => void {
  listeners.add(listener);

  if (typeof window !== 'undefined' && !isWindowBound) {
    window.addEventListener(DOM_EVENT.STORAGE, handleStorageEvent);
    isWindowBound = true;
  }

  return () => {
    listeners.delete(listener);

    if (listeners.size === 0 && typeof window !== 'undefined' && isWindowBound) {
      window.removeEventListener(DOM_EVENT.STORAGE, handleStorageEvent);
      isWindowBound = false;
    }
  };
}
