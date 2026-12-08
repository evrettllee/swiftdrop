import { expect, test } from '@playwright/test';
import { FakeClock } from '@/shared/lib/clock';
import { readListParams, writeListParams } from './list-params';
import {
  createListParamsStore,
  LIST_HISTORY_MODE,
  LIST_SEARCH_DEBOUNCE_MS,
} from './list-params-store';
import { LIST_TEST_CONFIG as CONFIG, params } from './list-params-fixture';
import { currentSearchParams } from './useListParams';

function withWindowLocation(pathname: string, initialSearch: string) {
  let search = initialSearch === '' ? '' : `?${initialSearch.replace(/^\?/, '')}`;
  const prevWindowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const location = {
    pathname,
    get search() {
      return search;
    },
    set search(next: string) {
      search = next === '' ? '' : `?${next.replace(/^\?/, '')}`;
    },
  };

  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { location },
  });

  return {
    getSearch: () => location.search.replace(/^\?/, ''),
    setLocationSearch: (next: string) => {
      location.search = next;
    },
    restore: () => {
      if (prevWindowDescriptor === undefined) {
        Reflect.deleteProperty(globalThis, 'window');
      } else {
        Object.defineProperty(globalThis, 'window', prevWindowDescriptor);
      }
    },
  };
}

test('should read live location query only on matching route and fall back otherwise', () => {
  const env = withWindowLocation('/manager/map', 'sort=name%3Adesc&limit=50&courier=3');
  try {
    expect(currentSearchParams('/manager/map', params('limit=20')).toString()).toBe(
      'sort=name%3Adesc&limit=50&courier=3',
    );
    expect(currentSearchParams('/manager/orders', params('page=2&status=active')).toString()).toBe(
      'page=2&status=active',
    );
  } finally {
    env.restore();
  }
});

test('should preserve prior synchronous patches across consecutive updates before render commit', () => {
  const env = withWindowLocation('/manager/map', 'courier=1');
  const clock = new FakeClock(0);
  try {
    const staleFallback = params('courier=1');
    const store = createListParamsStore(
      CONFIG,
      {
        write: (next) => {
          const updated = next(currentSearchParams('/manager/map', staleFallback));
          env.setLocationSearch(updated.toString());
        },
      },
      clock,
    );

    store.typeSearch('Анна');
    store.update({ status: 'active' });
    store.update({ limit: 50 });
    store.update({ page: 2 });

    expect(readListParams(params(env.getSearch()), CONFIG)).toMatchObject({
      status: 'active',
      limit: 50,
      page: 2,
      q: 'Анна',
    });
    expect(params(env.getSearch()).get('courier')).toBe('1');
  } finally {
    env.restore();
  }
});

test('should reset page on filter change and cancel pending search cleanly', () => {
  const clock = new FakeClock(0);
  let search = 'status=active&page=3&limit=50';
  let writes = 0;
  const store = createListParamsStore(
    CONFIG,
    {
      write: (next) => {
        writes += 1;
        search = next(params(search)).toString();
      },
    },
    clock,
  );

  store.typeSearch('Лиса');
  store.cancelSearch();
  clock.advance(LIST_SEARCH_DEBOUNCE_MS);
  expect(writes).toBe(0);
  expect(search).toBe('status=active&page=3&limit=50');

  store.update({ status: 'all' }, LIST_HISTORY_MODE.PUSH);
  expect(readListParams(params(search), CONFIG)).toMatchObject({
    status: 'all',
    page: 1,
    limit: 50,
  });

  const clean = writeListParams(params('courier=7'), CONFIG.defaults, CONFIG);
  expect(clean.toString()).toBe('courier=7');
  expect(currentSearchParams('/manager/map', params('page=4')).toString()).toBe('page=4');
});
