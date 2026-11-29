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
  const rows = buildManagerZonesView(SAMPLE_ZONES, DEFAULT_ZONE_SORT);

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
  const cases: readonly { sort: ZoneSort; expectedNames: readonly string[] }[] = [
    {
      sort: `${ZONE_SORT_KEY.ORDERS}:asc`,
      expectedNames: ['Боровляны', 'Минск, центр', 'Минск', 'Без зоны'],
    },
    {
      sort: `${ZONE_SORT_KEY.NAME}:asc`,
      expectedNames: ['Боровляны', 'Минск', 'Минск, центр', 'Без зоны'],
    },
    {
      sort: `${ZONE_SORT_KEY.ON_TIME}:desc`,
      expectedNames: ['Минск', 'Минск, центр', 'Боровляны', 'Без зоны'],
    },
    {
      sort: `${ZONE_SORT_KEY.AVG_TIME}:asc`,
      expectedNames: ['Минск', 'Минск, центр', 'Боровляны', 'Без зоны'],
    },
    {
      sort: `${ZONE_SORT_KEY.REVENUE}:desc`,
      expectedNames: ['Минск', 'Минск, центр', 'Боровляны', 'Без зоны'],
    },
  ];

  for (const item of cases) {
    const rows = buildManagerZonesView(SAMPLE_ZONES, item.sort);
    expect(rows.map((row) => row.name)).toEqual(item.expectedNames);
  }
});

test('should tie-break equal order counts by zone name and return empty list for empty input', () => {
  const tied = buildManagerZonesView(
    [
      { ...SAMPLE_ZONES[1], orders: 10 },
      { ...SAMPLE_ZONES[3], orders: 10 },
    ],
    DEFAULT_ZONE_SORT,
  );

  expect(tied.map((row) => row.name)).toEqual(['Боровляны', 'Минск, центр']);
  expect(buildManagerZonesView([], DEFAULT_ZONE_SORT)).toEqual([]);
});
