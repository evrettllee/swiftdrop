import { expect, test } from '@playwright/test';
import { buildBusinessTabView } from './business-view';
import { buildDeliveryTabView } from './delivery-view';
import { buildMeasuredKpi, buildPctKpi, formatMoneyCompact } from './kpi-helpers';

const PERIOD = { from: '2026-11-06', to: '2026-11-12' };
const ZERO_FUNNEL = { created: 0, paid: 0, confirmed: 0, courierAssigned: 0, delivered: 0 };
const ZERO_LOSSES = {
  unpaidExpired: 0,
  cancelledBeforePayment: 0,
  cancelledAfterPayment: { client: 0, system: 0, staff: 0 },
  rejected: 0,
  inProgress: 0,
};

test('should format zero, integer, and fractional monetary amounts compactly', () => {
  expect(formatMoneyCompact(0)).toBe('0 BYN');
  expect(formatMoneyCompact(15)).toBe('15 BYN');
  expect(formatMoneyCompact(15.5)).toBe('15,50 BYN');
  expect(formatMoneyCompact(1250)).toBe('1\u00a0250 BYN');
});

test('should distinguish null from zero in percentage and measured KPIs', () => {
  expect(buildPctKpi('emptyPct', 'Показатель', null, null, true, null)).toMatchObject({
    value: '—',
    valueLabel: 'Нет данных',
  });
  expect(buildPctKpi('zeroPct', 'Показатель', 0, 0, true, null)).toMatchObject({
    value: '0%',
    valueLabel: undefined,
  });
  expect(buildMeasuredKpi('emptyVal', 'Сумма', null, null, true, formatMoneyCompact)).toMatchObject(
    {
      value: '—',
      valueLabel: 'Нет данных',
    },
  );
  expect(buildMeasuredKpi('zeroVal', 'Сумма', 0, 0, true, formatMoneyCompact)).toMatchObject({
    value: '0 BYN',
    valueLabel: undefined,
  });
});

test('should format business tab monetary KPIs consistently for empty and populated data', () => {
  const emptyView = buildBusinessTabView(
    {
      period: PERIOD,
      kpis: {
        ordersCreated: { value: 0, previous: 0 },
        revenue: { value: 0, previous: 0 },
        averageCheck: { value: null, previous: null },
        refunds: { value: { amount: 0, orders: 0 }, previous: { amount: 0, orders: 0 } },
      },
      funnel: ZERO_FUNNEL,
      losses: ZERO_LOSSES,
      revenueByDay: [],
    },
    true,
  );

  expect(emptyView.kpis.map((item) => item.value)).toEqual(['0', '0 BYN', '—', '0 BYN']);
  expect(emptyView.kpis[2].valueLabel).toBe('Нет данных');

  const mixedView = buildBusinessTabView(
    {
      period: PERIOD,
      kpis: {
        ordersCreated: { value: 10, previous: 5 },
        revenue: { value: 1250, previous: 15 },
        averageCheck: { value: 15.5, previous: 15 },
        refunds: { value: { amount: 15, orders: 1 }, previous: { amount: 0, orders: 0 } },
      },
      funnel: { created: 10, paid: 10, confirmed: 10, courierAssigned: 10, delivered: 10 },
      losses: ZERO_LOSSES,
      revenueByDay: [],
    },
    true,
  );

  expect(mixedView.kpis[1].value).toBe('1\u00a0250 BYN');
  expect(mixedView.kpis[2]).toMatchObject({
    value: '15,50 BYN',
    valueLabel: undefined,
    change: { direction: 'up', tone: 'positive', text: 'было 15 BYN' },
  });
  expect(mixedView.kpis[3].value).toBe('15 BYN');
});

test('should use em dash with accessible label for missing delivery KPIs', () => {
  const view = buildDeliveryTabView({
    period: PERIOD,
    kpis: {
      onTimeRate: { value: { onTime: 0, total: 0 }, previous: { onTime: 0, total: 0 } },
      averageDeliveryMinutes: { value: null, previous: null },
      autoAssignedRate: { value: { auto: 0, manual: 0 }, previous: { auto: 0, manual: 0 } },
      averageSearchSeconds: { value: null, previous: null },
    },
    onTimeByDay: [],
    offers: {
      accepted: 0,
      declined: 0,
      expired: 0,
      total: 0,
      orders: 0,
      maxDeclinesBeforeManual: 5,
    },
    zones: [],
  });

  for (const item of view.kpis) {
    expect(item).toMatchObject({ value: '—', valueLabel: 'Нет данных' });
  }
});
