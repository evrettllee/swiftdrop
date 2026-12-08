import { APP_LOCALE } from '@/shared/config';
import { HEADER_SORT_DIRECTION, type HeaderSortValue } from '@/shared/ui/table';
import type { AdminTariff } from '../api/admin-tariffs';

import { zonesText } from './zones';

export const TARIFF_SORT_KEY = {
  NAME: 'name',
  KM: 'pricePerKm',
  KG: 'pricePerKg',
  MIN: 'minPrice',
  FRAGILE: 'fragileFee',
  ZONES: 'zones',
  UPDATED: 'updatedAt',
  STATUS: 'status',
} as const;

export type TariffSortKey = (typeof TARIFF_SORT_KEY)[keyof typeof TARIFF_SORT_KEY];
export type TariffSort = HeaderSortValue<TariffSortKey>;

export const DEFAULT_TARIFF_SORT: TariffSort = `${TARIFF_SORT_KEY.STATUS}:${HEADER_SORT_DIRECTION.DESC}`;

export const TARIFF_SORTS: readonly TariffSort[] = [
  `${TARIFF_SORT_KEY.STATUS}:${HEADER_SORT_DIRECTION.DESC}`,
  `${TARIFF_SORT_KEY.STATUS}:${HEADER_SORT_DIRECTION.ASC}`,
  `${TARIFF_SORT_KEY.NAME}:${HEADER_SORT_DIRECTION.ASC}`,
  `${TARIFF_SORT_KEY.NAME}:${HEADER_SORT_DIRECTION.DESC}`,
  `${TARIFF_SORT_KEY.MIN}:${HEADER_SORT_DIRECTION.ASC}`,
  `${TARIFF_SORT_KEY.MIN}:${HEADER_SORT_DIRECTION.DESC}`,
  `${TARIFF_SORT_KEY.KM}:${HEADER_SORT_DIRECTION.ASC}`,
  `${TARIFF_SORT_KEY.KM}:${HEADER_SORT_DIRECTION.DESC}`,
  `${TARIFF_SORT_KEY.KG}:${HEADER_SORT_DIRECTION.ASC}`,
  `${TARIFF_SORT_KEY.KG}:${HEADER_SORT_DIRECTION.DESC}`,
  `${TARIFF_SORT_KEY.FRAGILE}:${HEADER_SORT_DIRECTION.ASC}`,
  `${TARIFF_SORT_KEY.FRAGILE}:${HEADER_SORT_DIRECTION.DESC}`,
  `${TARIFF_SORT_KEY.ZONES}:${HEADER_SORT_DIRECTION.DESC}`,
  `${TARIFF_SORT_KEY.ZONES}:${HEADER_SORT_DIRECTION.ASC}`,
  `${TARIFF_SORT_KEY.UPDATED}:${HEADER_SORT_DIRECTION.DESC}`,
  `${TARIFF_SORT_KEY.UPDATED}:${HEADER_SORT_DIRECTION.ASC}`,
];

const nameCollator = new Intl.Collator(APP_LOCALE);

function parseTariffSort(sort: TariffSort) {
  const [rawKey, rawDirection] = sort.split(':');
  const matchedKey = Object.values(TARIFF_SORT_KEY).find((candidate) => candidate === rawKey);
  if (matchedKey === undefined) {
    return { key: TARIFF_SORT_KEY.STATUS, direction: HEADER_SORT_DIRECTION.DESC };
  }
  const direction =
    rawDirection === HEADER_SORT_DIRECTION.ASC
      ? HEADER_SORT_DIRECTION.ASC
      : HEADER_SORT_DIRECTION.DESC;

  return { key: matchedKey, direction };
}

function compareField(left: AdminTariff, right: AdminTariff, key: TariffSortKey): number {
  switch (key) {
    case TARIFF_SORT_KEY.NAME:
      return nameCollator.compare(left.name, right.name);
    case TARIFF_SORT_KEY.KM:
      return left.pricePerKm - right.pricePerKm;
    case TARIFF_SORT_KEY.KG:
      return left.pricePerKg - right.pricePerKg;
    case TARIFF_SORT_KEY.MIN:
      return left.minPrice - right.minPrice;
    case TARIFF_SORT_KEY.FRAGILE:
      return left.fragileFee - right.fragileFee;
    case TARIFF_SORT_KEY.ZONES: {
      const activeDiff =
        left.zones.filter((zone) => zone.isActive).length -
        right.zones.filter((zone) => zone.isActive).length;

      return (
        activeDiff ||
        left.zones.length - right.zones.length ||
        nameCollator.compare(zonesText(left.zones, false), zonesText(right.zones, false))
      );
    }
    case TARIFF_SORT_KEY.UPDATED:
      return left.updatedAt.getTime() - right.updatedAt.getTime();
    case TARIFF_SORT_KEY.STATUS:
      return Number(left.isActive) - Number(right.isActive);
  }
}

export function sortTariffs(items: readonly AdminTariff[], sort: TariffSort): AdminTariff[] {
  const parsed = parseTariffSort(sort);
  const sign = parsed.direction === HEADER_SORT_DIRECTION.ASC ? 1 : -1;

  return [...items].sort(
    (left, right) =>
      compareField(left, right, parsed.key) * sign ||
      nameCollator.compare(left.name, right.name) ||
      left.tariffId - right.tariffId,
  );
}
