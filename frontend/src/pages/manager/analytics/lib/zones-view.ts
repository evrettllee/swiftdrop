import type { DeliveryZoneRow } from '@/shared/analytics-api';
import { APP_LOCALE } from '@/shared/config';
import { formatDurationMinutes, formatWhole, shareOf } from '@/shared/lib/format';
import { HEADER_SORT_DIRECTION, type HeaderSortValue } from '@/shared/ui/table';
import { MANAGER_ANALYTICS_TEXTS as TEXTS } from '../config/texts';

export const ZONE_SORT_KEY = {
  NAME: 'name',
  ORDERS: 'orders',
  ON_TIME: 'onTimePct',
  AVG_TIME: 'averageDeliveryMinutes',
  MANUAL: 'manualAssigned',
  REVENUE: 'revenue',
} as const;

export type ZoneSortKey = (typeof ZONE_SORT_KEY)[keyof typeof ZONE_SORT_KEY];

export type ZoneSort = HeaderSortValue<ZoneSortKey>;

export const DEFAULT_ZONE_SORT: ZoneSort = `${ZONE_SORT_KEY.ORDERS}:${HEADER_SORT_DIRECTION.DESC}`;

export type ZoneRowView = {
  key: string;
  name: string;
  orders: string;
  onTime: string;
  avgTime: string;
  manual: string;
  revenue: string;
};

type ParsedZoneSort = {
  key: ZoneSortKey;
  direction: typeof HEADER_SORT_DIRECTION.ASC | typeof HEADER_SORT_DIRECTION.DESC;
};

function parseSort(sort: ZoneSort): ParsedZoneSort {
  const [rawKey, rawDirection] = sort.split(':');
  const key =
    Object.values(ZONE_SORT_KEY).find((candidate) => candidate === rawKey) ?? ZONE_SORT_KEY.ORDERS;
  const direction =
    rawDirection === HEADER_SORT_DIRECTION.ASC
      ? HEADER_SORT_DIRECTION.ASC
      : HEADER_SORT_DIRECTION.DESC;

  return { key, direction };
}

function metricValueOf(row: DeliveryZoneRow, key: Exclude<ZoneSortKey, 'name'>): number | null {
  if (key === ZONE_SORT_KEY.ON_TIME) {
    return shareOf(row.onTime, row.onTimeTotal);
  }

  return row[key];
}

function compareByKey(
  first: DeliveryZoneRow,
  second: DeliveryZoneRow,
  parsed: ParsedZoneSort,
): number {
  const sign = parsed.direction === HEADER_SORT_DIRECTION.ASC ? 1 : -1;

  if (parsed.key === ZONE_SORT_KEY.NAME) {
    return first.name.localeCompare(second.name, APP_LOCALE) * sign;
  }

  const left = metricValueOf(first, parsed.key);
  const right = metricValueOf(second, parsed.key);

  if (left === null && right === null) {
    return 0;
  }

  if (left === null || right === null) {
    return left === null ? 1 : -1;
  }

  return (left - right) * sign;
}

function compareZones(
  first: DeliveryZoneRow,
  second: DeliveryZoneRow,
  parsed: ParsedZoneSort,
): number {
  return (
    Number(first.zoneId === null) - Number(second.zoneId === null) ||
    compareByKey(first, second, parsed) ||
    first.name.localeCompare(second.name, APP_LOCALE) ||
    (first.zoneId ?? 0) - (second.zoneId ?? 0)
  );
}

export function buildManagerZonesView(
  rows: readonly DeliveryZoneRow[],
  sort: ZoneSort,
): readonly ZoneRowView[] {
  const parsed = parseSort(sort);
  const ordered = [...rows].sort((first, second) => compareZones(first, second, parsed));

  return ordered.map((row) => {
    const pct = shareOf(row.onTime, row.onTimeTotal);

    return {
      key: row.zoneId === null ? 'none' : String(row.zoneId),
      name: row.name,
      orders: formatWhole(row.orders),
      onTime: pct === null ? TEXTS.EMPTY : `${pct}%`,
      avgTime:
        row.averageDeliveryMinutes === null
          ? TEXTS.EMPTY
          : formatDurationMinutes(row.averageDeliveryMinutes),
      manual: formatWhole(row.manualAssigned),
      revenue: formatWhole(Math.round(row.revenue)),
    };
  });
}
