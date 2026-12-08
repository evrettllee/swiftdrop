import { expect, test } from '@playwright/test';
import type { DeliveryZoneRow } from './admin-analytics-schemas';
import {
  DEFAULT_DELIVERY_ZONE_SORT,
  DELIVERY_ZONE_SORT_KEY,
  sortDeliveryZones,
} from './delivery-zones-sort';
import { ANALYTICS_SORT_DIRECTION } from './manager-analytics';

const ROWS: DeliveryZoneRow[] = [
  {
    zoneId: null,
    name: 'Без зоны',
    orders: 99,
    onTime: 90,
    onTimeTotal: 99,
    averageDeliveryMinutes: 10,
    manualAssigned: 0,
    revenue: 9000,
  },
  {
    zoneId: 2,
    name: 'Бета',
    orders: 12,
    onTime: 6,
    onTimeTotal: 12,
    averageDeliveryMinutes: 40,
    manualAssigned: 2,
    revenue: 1200,
  },
  {
    zoneId: 1,
    name: 'Альфа',
    orders: 30,
    onTime: 27,
    onTimeTotal: 30,
    averageDeliveryMinutes: 25,
    manualAssigned: 1,
    revenue: 3000,
  },
];

test('should keep unassigned zone last when sorting by default metric descending', () => {
  const sorted = sortDeliveryZones(ROWS, DEFAULT_DELIVERY_ZONE_SORT);

  expect(sorted.map((row) => row.zoneId)).toEqual([1, 2, null]);
});

test('should sort zones ascending by name while keeping unassigned zone last', () => {
  const sorted = sortDeliveryZones(
    ROWS,
    `${DELIVERY_ZONE_SORT_KEY.NAME}:${ANALYTICS_SORT_DIRECTION.ASC}`,
  );

  expect(sorted.map((row) => row.zoneId)).toEqual([1, 2, null]);
});

test('should place null on-time percentage zones after measured zones', () => {
  const withNullRatio: DeliveryZoneRow[] = [
    ...ROWS,
    {
      zoneId: 3,
      name: 'Гамма',
      orders: 5,
      onTime: 0,
      onTimeTotal: 0,
      averageDeliveryMinutes: null,
      manualAssigned: 0,
      revenue: 400,
    },
  ];
  const sorted = sortDeliveryZones(
    withNullRatio,
    `${DELIVERY_ZONE_SORT_KEY.ON_TIME}:${ANALYTICS_SORT_DIRECTION.ASC}`,
  );

  expect(sorted.map((row) => row.zoneId)).toEqual([2, 1, 3, null]);
});
