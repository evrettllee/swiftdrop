import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import {
  type ListParamsConfig,
  type ListParamValues,
  type ListUntil,
  listParamsKey,
  readListParams,
  untilForKey,
} from './list-params';
import {
  createListParamsStore,
  LIST_HISTORY_MODE,
  type ListHistoryMode,
} from './list-params-store';

export type ListParams<T extends ListParamValues> = {
  values: T;
  update: (patch: Partial<T>, mode?: ListHistoryMode) => void;
  searchText: string;
  setSearchText: (text: string) => void;
  until: number | null;
  setUntil: (until: number | null) => void;
  resetUntil: () => void;
};

export function currentSearchParams(pathname: string, fallback: URLSearchParams): URLSearchParams {
  return typeof window !== 'undefined' && window.location.pathname === pathname
    ? new URLSearchParams(window.location.search)
    : new URLSearchParams(fallback);
}

function searchOf<T extends ListParamValues>(values: T, config: ListParamsConfig<T>): string {
  const value = config.searchKey === undefined ? null : values[config.searchKey];

  return typeof value === 'string' ? value : '';
}

function useSearchParamsWriter() {
  const { pathname } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const pathnameRef = useRef(pathname);
  const setSearchParamsRef = useRef(setSearchParams);

  useEffect(() => {
    pathnameRef.current = pathname;
    setSearchParamsRef.current = setSearchParams;
  }, [pathname, setSearchParams]);

  const write = useCallback(
    (next: (current: URLSearchParams) => URLSearchParams, mode: ListHistoryMode) =>
      setSearchParamsRef.current(
        (current) => next(currentSearchParams(pathnameRef.current, current)),
        {
          replace: mode === LIST_HISTORY_MODE.REPLACE,
        },
      ),
    [],
  );

  return { searchParams, write };
}

export function useListParams<T extends ListParamValues>(
  config: ListParamsConfig<T>,
  defaultOverrides?: Partial<T>,
): ListParams<T> {
  const { searchParams, write } = useSearchParamsWriter();
  const values = useMemo(
    () => readListParams(searchParams, config, defaultOverrides),
    [searchParams, config, defaultOverrides],
  );
  const key = listParamsKey(values, config);
  const urlSearch = searchOf(values, config);
  const [searchText, setText] = useState(urlSearch);
  const [syncedSearch, setSyncedSearch] = useState(urlSearch);
  const [untilState, setUntilState] = useState<ListUntil | null>(null);
  if (urlSearch !== syncedSearch) {
    setSyncedSearch(urlSearch);
    if (urlSearch !== searchText.trim()) setText(urlSearch);
  }
  const store = useMemo(
    () => createListParamsStore(config, { write, defaults: defaultOverrides }),
    [config, write, defaultOverrides],
  );
  useEffect(() => () => store.cancelSearch(), [store]);
  const setSearchText = useCallback(
    (text: string) => {
      setText(text);
      store.typeSearch(text);
    },
    [store],
  );
  const setUntil = useCallback(
    (until: number | null) => setUntilState(until === null ? null : { key, until }),
    [key],
  );
  const resetUntil = useCallback(() => setUntilState(null), []);

  return {
    values,
    update: store.update,
    searchText,
    setSearchText,
    until: untilForKey(untilState, key),
    setUntil,
    resetUntil,
  };
}
