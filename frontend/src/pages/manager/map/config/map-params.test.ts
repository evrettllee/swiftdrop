import { expect, test } from '@playwright/test';
import { readListParams, writeListParams } from '@/shared/lib/list-params';
import { MANAGER_COURIER_SORT, MANAGER_SEARCH_MAX_LENGTH } from '@/shared/staff-api';
import { MAP_FILTER } from './map';
import { MAP_PARAMS_CONFIG } from './map-params';

test('should read valid single state, multiple vehicles, sort, page, limit, and search from URL', () => {
  const params = new URLSearchParams(
    'state=free&vehicleType=car,foot,car&q=%20%D0%95%D0%B3%D0%BE%D1%80%20&sort=rating:desc&page=3&limit=50',
  );

  expect(readListParams(params, MAP_PARAMS_CONFIG)).toEqual({
    state: MAP_FILTER.FREE,
    vehicleType: ['foot', 'car'],
    q: 'Егор',
    sort: MANAGER_COURIER_SORT.RATING_DESC,
    page: 3,
    limit: 50,
  });
});

test('should fall back to defaults for invalid state, vehicleType, sort, page, limit, or overlong search', () => {
  const tooLong = 'а'.repeat(MANAGER_SEARCH_MAX_LENGTH + 1);
  const params = new URLSearchParams(
    `state=offer&vehicleType=car,plane&q=${tooLong}&sort=unknown:asc&page=0&limit=33`,
  );

  expect(readListParams(params, MAP_PARAMS_CONFIG)).toEqual(MAP_PARAMS_CONFIG.defaults);
});

test('should preserve other params and omit defaults when serializing URL params', () => {
  const base = new URLSearchParams(
    'state=on_order&vehicleType=foot%2Ccar&q=Лиса&sort=name:asc&page=3&limit=50&courier=7',
  );
  const current = readListParams(base, MAP_PARAMS_CONFIG);

  expect(
    writeListParams(
      base,
      { ...current, vehicleType: ['car'], page: 1 },
      MAP_PARAMS_CONFIG,
    ).toString(),
  ).toBe(
    'courier=7&state=on_order&vehicleType=car&q=%D0%9B%D0%B8%D1%81%D0%B0&sort=name%3Aasc&limit=50',
  );
  expect(writeListParams(base, { ...current, vehicleType: [] }, MAP_PARAMS_CONFIG).toString()).toBe(
    'courier=7&state=on_order&q=%D0%9B%D0%B8%D1%81%D0%B0&sort=name%3Aasc&page=3&limit=50',
  );
  expect(writeListParams(base, { ...current, state: null }, MAP_PARAMS_CONFIG).toString()).toBe(
    'courier=7&vehicleType=foot%2Ccar&q=%D0%9B%D0%B8%D1%81%D0%B0&sort=name%3Aasc&page=3&limit=50',
  );
});
