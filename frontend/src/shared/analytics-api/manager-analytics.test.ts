import { expect, test } from '@playwright/test';
import { analyticsSummarySchema } from './manager-analytics';

const BASE_SUMMARY = {
  period: {
    from: '2026-11-06',
    to: '2026-11-12',
    previousFrom: '2026-10-30',
    previousTo: '2026-11-05',
  },
  kpis: {
    delivered: {
      current: { delivered: 289, total: 312 },
      previous: { delivered: 268, total: 290 },
    },
    onTime: { current: { pct: 91, count: 263 }, previous: { pct: 89.5, count: 240 } },
    avgDeliveryMin: { current: 34, previous: 37 },
    cancelled: {
      current: { pct: 4.2, count: 13, by: { client: 9, system: 3, staff: 1 } },
      previous: { pct: 3.1, count: 9, by: { client: 6, system: 3, staff: 0 } },
    },
    rejected: { current: { pct: 0.6, count: 2 }, previous: { pct: 0.3, count: 1 } },
    revenue: {
      current: { total: '3184.40', avgCheck: '11.02', orders: 289 },
      previous: { total: '2950.00', avgCheck: '11.01', orders: 268 },
    },
    courierSearch: { current: { avgMin: 1.8, manual: 6 }, previous: { avgMin: 2.1, manual: 4 } },
  },
  days: [{ date: '2026-11-06', delivered: 36, cancelled: 2, rejected: 1, inProgress: 0 }],
  hours: [{ hour: 12, avgOrders: 4.3 }],
};

test('should parse manager analytics summary payload with delivery zones including Без зоны', () => {
  const parsed = analyticsSummarySchema.parse({
    ...BASE_SUMMARY,
    zones: [
      {
        zoneId: 1,
        name: 'Минск',
        orders: 214,
        onTime: 197,
        onTimeTotal: 214,
        averageDeliveryMinutes: 33,
        manualAssigned: 5,
        revenue: 3402,
      },
      {
        zoneId: null,
        name: 'Без зоны',
        orders: 4,
        onTime: 0,
        onTimeTotal: 0,
        averageDeliveryMinutes: null,
        manualAssigned: 1,
        revenue: 56,
      },
    ],
  });

  expect(parsed.zones).toHaveLength(2);
  expect(parsed.zones[1].zoneId).toBeNull();
});

test('should reject manager analytics summary when zones array is missing', () => {
  expect(analyticsSummarySchema.safeParse(BASE_SUMMARY).success).toBe(false);
});
