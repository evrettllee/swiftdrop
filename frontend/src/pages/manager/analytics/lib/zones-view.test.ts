import { expect, test } from '@playwright/test';
import type { DeliveryZoneRow } from '@/shared/analytics-api';
import {
  buildManagerZonesView,
  DEFAULT_ZONE_SORT,
  ZONE_SORT_KEY,
  type ZoneSort,
} from './zones-view';

const SAMPLE_ZONES: readonly DeliveryZoneRow[] = [
  {
    zoneId: null,
    name: 'Без зоны',
    orders: 500,
    onTime: 50,
    onTimeTotal: 100,
    averageDeliveryMinutes: 60,
    manualAssigned: 99,
    revenue: 9999,
  },
  {
    zoneId: 2,
    name: 'Минск, центр',
    orders: 61,
    onTime: 53,
    onTimeTotal: 61,
    averageDeliveryMinutes: 38,
    manualAssigned: 3,
    revenue: 1151,
  },
  {
    zoneId: 1,
    name: 'Минск',
    orders: 214,
    onTime: 197,
    onTimeTotal: 214,
    averageDeliveryMinutes: 33,
    manualAssigned: 5,
    revenue: 3402.4,
  },
  {
    zoneId: 3,
    name: 'Боровляны',
    orders: 14,
    onTime: 0,
    onTimeTotal: 0,
    averageDeliveryMinutes: null,
    manualAssigned: 1,
    revenue: 259.6,
  },
];

test('should sort zones by orders descending by default with Без зоны always last', () => {
  const before = structuredClone(SAMPLE_ZONES);
  const rows = buildManagerZonesView(SAMPLE_ZONES, DEFAULT_ZONE_SORT);

  expect(SAMPLE_ZONES).toEqual(before);
  expect(rows.map((row) => row.name)).toEqual(['Минск', 'Минск, центр', 'Боровляны', 'Без зоны']);
  expect(rows[0]).toEqual({
    key: '1',
    name: 'Минск',
    orders: '214',
    onTime: '92%',
    avgTime: '33 мин',
    manual: '5',
    revenue: '3\u00A0402',
  });
  expect(rows[2]).toMatchObject({
    key: '3',
    name: 'Боровляны',
    onTime: '—',
    avgTime: '—',
    revenue: '260',
  });
});

test('should keep Без зоны last and place null metrics last under every sort order', () => {
  const cases: readonly [ZoneSort, readonly string[]][] = [
    [`${ZONE_SORT_KEY.ORDERS}:asc`, ['Боровляны', 'Минск, центр', 'Минск', 'Без зоны']],
    [`${ZONE_SORT_KEY.NAME}:asc`, ['Боровляны', 'Минск', 'Минск, центр', 'Без зоны']],
    [`${ZONE_SORT_KEY.NAME}:desc`, ['Минск, центр', 'Минск', 'Боровляны', 'Без зоны']],
    [`${ZONE_SORT_KEY.ON_TIME}:desc`, ['Минск', 'Минск, центр', 'Боровляны', 'Без зоны']],
    [`${ZONE_SORT_KEY.ON_TIME}:asc`, ['Минск, центр', 'Минск', 'Боровляны', 'Без зоны']],
    [`${ZONE_SORT_KEY.AVG_TIME}:asc`, ['Минск', 'Минск, центр', 'Боровляны', 'Без зоны']],
    [`${ZONE_SORT_KEY.AVG_TIME}:desc`, ['Минск, центр', 'Минск', 'Боровляны', 'Без зоны']],
    [`${ZONE_SORT_KEY.MANUAL}:asc`, ['Боровляны', 'Минск, центр', 'Минск', 'Без зоны']],
    [`${ZONE_SORT_KEY.MANUAL}:desc`, ['Минск', 'Минск, центр', 'Боровляны', 'Без зоны']],
    [`${ZONE_SORT_KEY.REVENUE}:desc`, ['Минск', 'Минск, центр', 'Боровляны', 'Без зоны']],
    [`${ZONE_SORT_KEY.REVENUE}:asc`, ['Боровляны', 'Минск, центр', 'Минск', 'Без зоны']],
  ];

  for (const [sort, expectedNames] of cases) {
    expect(buildManagerZonesView(SAMPLE_ZONES, sort).map((row) => row.name)).toEqual(expectedNames);
  }
});

test('should tie-break equal values deterministically, keep zero values distinct from missing, and handle empty input', () => {
  const tied = buildManagerZonesView(
    [
      { ...SAMPLE_ZONES[1], orders: 10 },
      { ...SAMPLE_ZONES[3], orders: 10 },
    ],
    DEFAULT_ZONE_SORT,
  );
  const zeroRow = buildManagerZonesView(
    [
      {
        ...SAMPLE_ZONES[3],
        zoneId: 9,
        name: 'Нулевая',
        orders: 1,
        onTimeTotal: 1,
        averageDeliveryMinutes: 0,
        manualAssigned: 0,
        revenue: 0,
      },
    ],
    DEFAULT_ZONE_SORT,
  );

  expect(tied.map((row) => row.name)).toEqual(['Боровляны', 'Минск, центр']);
  expect(zeroRow[0]).toMatchObject({ onTime: '0%', avgTime: '0 мин', manual: '0', revenue: '0' });
  expect(buildManagerZonesView([], DEFAULT_ZONE_SORT)).toEqual([]);
});
