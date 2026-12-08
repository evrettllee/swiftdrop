import { useCallback, useMemo } from 'react';
import type { ListCollection, ListPageSize } from '@/shared/config';
import type { ListParamsConfig, ListParamValues } from './list-params';
import { LIST_HISTORY_MODE } from './list-params-store';
import { type ListParams, useListParams } from './useListParams';
import { usePageSizePreference } from './usePageSizePreference';

export type CollectionListParams<T extends ListParamValues & { limit: ListPageSize }> =
  ListParams<T> & {
    setLimit: (limit: ListPageSize) => void;
    replacePage: (page: number) => void;
  };

export function useCollectionListParams<T extends ListParamValues & { limit: ListPageSize }>(
  config: ListParamsConfig<T>,
  collection: ListCollection,
): CollectionListParams<T> {
  const [preferredLimit, persistLimit] = usePageSizePreference(collection);
  const defaultOverrides = useMemo(() => {
    const overrides: Partial<T> = {};
    Object.assign(overrides, { limit: preferredLimit });

    return overrides;
  }, [preferredLimit]);
  const params = useListParams<T>(config, defaultOverrides);
  const { update } = params;
  const pageKey = config.pageKey ?? 'page';

  const setLimit = useCallback(
    (limit: ListPageSize) => {
      const patch: Partial<T> = {};
      Object.assign(patch, { limit });
      persistLimit(limit);
      update(patch);
    },
    [persistLimit, update],
  );

  const replacePage = useCallback(
    (page: number) => {
      const patch: Partial<T> = {};
      Object.assign(patch, { [pageKey]: page });
      update(patch, LIST_HISTORY_MODE.REPLACE);
    },
    [pageKey, update],
  );

  return { ...params, setLimit, replacePage };
}
