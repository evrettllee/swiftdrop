import { APP_LOCALE } from '@/shared/config';
import { shareOf } from '@/shared/lib/format';
import type { DeliveryZoneRow } from './admin-analytics-schemas';
import { ANALYTICS_SORT_DIRECTION, type AnalyticsSortDirection } from './manager-analytics';

export const DELIVERY_ZONE_SORT_KEY = {
  NAME: 'name',
  ORDERS: 'orders',
  ON_TIME: 'onTimePct',
  AVG_TIME: 'averageDeliveryMinutes',
  MANUAL: 'manualAssigned',
  REVENUE: 'revenue',
} as const;

export type DeliveryZoneSortKey =
  (typeof DELIVERY_ZONE_SORT_KEY)[keyof typeof DELIVERY_ZONE_SORT_KEY];

export type DeliveryZoneSort = `${DeliveryZoneSortKey}:${AnalyticsSortDirection}`;

export const DEFAULT_DELIVERY_ZONE_SORT: DeliveryZoneSort = `${DELIVERY_ZONE_SORT_KEY.ORDERS}:${ANALYTICS_SORT_DIRECTION.DESC}`;

type ParsedSort = {
  key: DeliveryZoneSortKey;
  direction: AnalyticsSortDirection;
};

function parseSort(sort: DeliveryZoneSort): ParsedSort {
  const [rawKey, rawDirection] = sort.split(':');
  const key =
    Object.values(DELIVERY_ZONE_SORT_KEY).find((candidate) => candidate === rawKey) ??
    DELIVERY_ZONE_SORT_KEY.ORDERS;
  const direction =
    rawDirection === ANALYTICS_SORT_DIRECTION.ASC
      ? ANALYTICS_SORT_DIRECTION.ASC
      : ANALYTICS_SORT_DIRECTION.DESC;

  return { key, direction };
}

function metricOf(row: DeliveryZoneRow, key: Exclude<DeliveryZoneSortKey, 'name'>): number | null {
  return key === DELIVERY_ZONE_SORT_KEY.ON_TIME ? shareOf(row.onTime, row.onTimeTotal) : row[key];
}

function compareByKey(first: DeliveryZoneRow, second: DeliveryZoneRow, parsed: ParsedSort): number {
  const sign = parsed.direction === ANALYTICS_SORT_DIRECTION.ASC ? 1 : -1;

  if (parsed.key === DELIVERY_ZONE_SORT_KEY.NAME) {
    return first.name.localeCompare(second.name, APP_LOCALE) * sign;
  }

  const left = metricOf(first, parsed.key);
  const right = metricOf(second, parsed.key);

  if (left === null && right === null) {
    return 0;
  }

  if (left === null || right === null) {
    return left === null ? 1 : -1;
  }

  return (left - right) * sign;
}

export function sortDeliveryZones(
  rows: readonly DeliveryZoneRow[],
  sort: DeliveryZoneSort,
): DeliveryZoneRow[] {
  const parsed = parseSort(sort);

  return [...rows].sort(
    (first, second) =>
      Number(first.zoneId === null) - Number(second.zoneId === null) ||
      compareByKey(first, second, parsed) ||
      first.name.localeCompare(second.name, APP_LOCALE) ||
      (first.zoneId ?? 0) - (second.zoneId ?? 0),
  );
}
