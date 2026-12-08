import { useCallback, useSyncExternalStore } from 'react';
import { DEFAULT_LIST_PAGE_SIZE, type ListCollection, type ListPageSize } from '@/shared/config';
import { useAuthStore } from '@/shared/session';
import {
  readPageSizePreference,
  subscribePageSizePreference,
  writePageSizePreference,
} from './page-size-preference';

export function usePageSizePreference(
  collection: ListCollection,
): readonly [ListPageSize, (size: ListPageSize) => void] {
  const userId = useAuthStore((state) => state.user?.userId ?? null);
  const pageSize = useSyncExternalStore(
    subscribePageSizePreference,
    () => readPageSizePreference(userId, collection),
    () => DEFAULT_LIST_PAGE_SIZE,
  );
  const setPageSize = useCallback(
    (size: ListPageSize) => writePageSizePreference(userId, collection, size),
    [userId, collection],
  );

  return [pageSize, setPageSize] as const;
}
