import {
  DEFAULT_DELIVERY_ZONE_SORT,
  DELIVERY_ZONE_SORT_KEY,
  type DeliveryZoneRow,
  type DeliveryZoneSort,
  type DeliveryZoneSortKey,
  sortDeliveryZones,
} from '@/shared/analytics-api';
import { formatDurationMinutes, formatWhole, shareOf } from '@/shared/lib/format';
import { MANAGER_ANALYTICS_TEXTS as TEXTS } from '../config/texts';

export const ZONE_SORT_KEY = DELIVERY_ZONE_SORT_KEY;
export type ZoneSortKey = DeliveryZoneSortKey;
export type ZoneSort = DeliveryZoneSort;
export const DEFAULT_ZONE_SORT = DEFAULT_DELIVERY_ZONE_SORT;

export type ZoneRowView = {
  key: string;
  name: string;
  orders: string;
  onTime: string;
  avgTime: string;
  manual: string;
  revenue: string;
};

export function buildManagerZonesView(
  rows: readonly DeliveryZoneRow[],
  sort: ZoneSort,
): readonly ZoneRowView[] {
  return sortDeliveryZones(rows, sort).map((row) => {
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
