import { APP_LOCALE } from '@/shared/config';
import type { ManagerZone } from '@/shared/staff-api';
import { HEADER_SORT_DIRECTION, type HeaderSortValue } from '@/shared/ui/table';

export const ZONE_SORT_KEY = {
  NAME: 'name',
  TARIFF: 'tariff',
  PRIORITY: 'priority',
  AREA: 'area',
  UPDATED: 'updatedAt',
  STATUS: 'status',
} as const;

export type ZoneSortKey = (typeof ZONE_SORT_KEY)[keyof typeof ZONE_SORT_KEY];
export type ZoneListSort = HeaderSortValue<ZoneSortKey>;

export const DEFAULT_ZONE_LIST_SORT: ZoneListSort = `${ZONE_SORT_KEY.NAME}:${HEADER_SORT_DIRECTION.ASC}`;

export const ZONE_LIST_SORTS: readonly ZoneListSort[] = [
  `${ZONE_SORT_KEY.NAME}:${HEADER_SORT_DIRECTION.ASC}`,
  `${ZONE_SORT_KEY.NAME}:${HEADER_SORT_DIRECTION.DESC}`,
  `${ZONE_SORT_KEY.TARIFF}:${HEADER_SORT_DIRECTION.ASC}`,
  `${ZONE_SORT_KEY.TARIFF}:${HEADER_SORT_DIRECTION.DESC}`,
  `${ZONE_SORT_KEY.PRIORITY}:${HEADER_SORT_DIRECTION.DESC}`,
  `${ZONE_SORT_KEY.PRIORITY}:${HEADER_SORT_DIRECTION.ASC}`,
  `${ZONE_SORT_KEY.AREA}:${HEADER_SORT_DIRECTION.DESC}`,
  `${ZONE_SORT_KEY.AREA}:${HEADER_SORT_DIRECTION.ASC}`,
  `${ZONE_SORT_KEY.UPDATED}:${HEADER_SORT_DIRECTION.DESC}`,
  `${ZONE_SORT_KEY.UPDATED}:${HEADER_SORT_DIRECTION.ASC}`,
  `${ZONE_SORT_KEY.STATUS}:${HEADER_SORT_DIRECTION.DESC}`,
  `${ZONE_SORT_KEY.STATUS}:${HEADER_SORT_DIRECTION.ASC}`,
];

const textCollator = new Intl.Collator(APP_LOCALE);

function parseZoneSort(sort: ZoneListSort) {
  const [rawKey, rawDirection] = sort.split(':');
  const key =
    Object.values(ZONE_SORT_KEY).find((candidate) => candidate === rawKey) ?? ZONE_SORT_KEY.NAME;
  const direction =
    rawDirection === HEADER_SORT_DIRECTION.DESC
      ? HEADER_SORT_DIRECTION.DESC
      : HEADER_SORT_DIRECTION.ASC;

  return { key, direction };
}

function compareField(left: ManagerZone, right: ManagerZone, key: ZoneSortKey): number {
  switch (key) {
    case ZONE_SORT_KEY.NAME:
      return textCollator.compare(left.name, right.name);
    case ZONE_SORT_KEY.TARIFF:
      return textCollator.compare(left.tariff.name, right.tariff.name);
    case ZONE_SORT_KEY.PRIORITY:
      return left.priority - right.priority;
    case ZONE_SORT_KEY.AREA:
      return left.areaKm2 - right.areaKm2;
    case ZONE_SORT_KEY.UPDATED:
      return Date.parse(left.updatedAt) - Date.parse(right.updatedAt);
    case ZONE_SORT_KEY.STATUS:
      return Number(left.isActive) - Number(right.isActive);
  }
}

export function visibleZones(
  zones: readonly ManagerZone[],
  search: string,
  isDisabledShown: boolean,
  sort: ZoneListSort = DEFAULT_ZONE_LIST_SORT,
): ManagerZone[] {
  const query = search.trim().toLocaleLowerCase(APP_LOCALE);
  const parsed = parseZoneSort(sort);
  const sign = parsed.direction === HEADER_SORT_DIRECTION.ASC ? 1 : -1;

  return zones
    .filter((zone) => isDisabledShown || zone.isActive)
    .filter((zone) => query === '' || zone.name.toLocaleLowerCase(APP_LOCALE).includes(query))
    .sort(
      (left, right) =>
        compareField(left, right, parsed.key) * sign ||
        textCollator.compare(left.name, right.name) ||
        left.id - right.id,
    );
}
