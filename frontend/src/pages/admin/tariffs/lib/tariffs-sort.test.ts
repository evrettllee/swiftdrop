import { expect, test } from '@playwright/test';
import { HEADER_SORT_DIRECTION } from '@/shared/ui/table';
import type { AdminTariff } from '../api/admin-tariffs';
import { DEFAULT_TARIFF_SORT, sortTariffs, TARIFF_SORT_KEY } from './tariffs-sort';

function makeTariff(patch: Partial<AdminTariff> & { tariffId: number; name: string }): AdminTariff {
  return {
    pricePerKm: 10,
    pricePerKg: 5,
    minPrice: 100,
    fragileFee: 0,
    isActive: true,
    zones: [],
    updatedAt: new Date('2026-12-01T10:00:00.000Z'),
    updatedBy: null,
    ...patch,
  };
}

const TARIFFS: AdminTariff[] = [
  makeTariff({ tariffId: 2, name: 'Стандарт', isActive: false, minPrice: 120 }),
  makeTariff({ tariffId: 1, name: 'Экспресс', isActive: true, minPrice: 300 }),
  makeTariff({ tariffId: 3, name: 'Базовый', isActive: true, minPrice: 90 }),
];

test('should sort active tariffs first and alphabetically within group by default', () => {
  const sorted = sortTariffs(TARIFFS, DEFAULT_TARIFF_SORT);

  expect(sorted.map((item) => item.tariffId)).toEqual([3, 1, 2]);
});

test('should sort tariffs by min price ascending and tie-break by name and id', () => {
  const sorted = sortTariffs(TARIFFS, `${TARIFF_SORT_KEY.MIN}:${HEADER_SORT_DIRECTION.ASC}`);

  expect(sorted.map((item) => item.tariffId)).toEqual([3, 2, 1]);
});

test('should fall back to default status sort when unknown sort value passed', () => {
  const sorted = sortTariffs(TARIFFS, 'unknown:asc' as typeof DEFAULT_TARIFF_SORT);

  expect(sorted.map((item) => item.tariffId)).toEqual([3, 1, 2]);
});

test('should sort tariffs by active zone count, total zones, and zone names', () => {
  const withZones: AdminTariff[] = [
    makeTariff({ tariffId: 1, name: 'Без зон', zones: [] }),
    makeTariff({
      tariffId: 2,
      name: 'Одна активная',
      zones: [{ zoneId: 10, name: 'Север', isActive: true }],
    }),
    makeTariff({
      tariffId: 3,
      name: 'Две активные',
      zones: [
        { zoneId: 11, name: 'Центр', isActive: true },
        { zoneId: 12, name: 'Юг', isActive: true },
      ],
    }),
    makeTariff({
      tariffId: 4,
      name: 'Только выключенная',
      zones: [{ zoneId: 13, name: 'Запад', isActive: false }],
    }),
  ];

  expect(
    sortTariffs(withZones, `${TARIFF_SORT_KEY.ZONES}:${HEADER_SORT_DIRECTION.DESC}`).map(
      (item) => item.tariffId,
    ),
  ).toEqual([3, 2, 4, 1]);
  expect(
    sortTariffs(withZones, `${TARIFF_SORT_KEY.ZONES}:${HEADER_SORT_DIRECTION.ASC}`).map(
      (item) => item.tariffId,
    ),
  ).toEqual([1, 4, 2, 3]);
});
