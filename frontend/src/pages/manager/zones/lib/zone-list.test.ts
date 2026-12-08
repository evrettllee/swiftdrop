import { expect, test } from '@playwright/test';
import type { ManagerZone } from '@/shared/staff-api';
import { HEADER_SORT_DIRECTION } from '@/shared/ui/table';
import { DEFAULT_ZONE_LIST_SORT, visibleZones, ZONE_SORT_KEY } from './zone-list';

function makeZone(patch: Partial<ManagerZone> & { id: number; name: string }): ManagerZone {
  return {
    isActive: true,
    priority: 1,
    tariff: { id: 1, name: 'Базовый' },
    vertexCount: 4,
    areaKm2: 12,
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...patch,
  };
}

const ZONES: ManagerZone[] = [
  makeZone({ id: 2, name: 'Юг', priority: 10, isActive: false, areaKm2: 8 }),
  makeZone({ id: 1, name: 'Центр', priority: 5, isActive: true, areaKm2: 24 }),
  makeZone({ id: 3, name: 'Арбат', priority: 5, isActive: true, areaKm2: 15 }),
];

test('should filter zones by search and disabled flag while sorting by name ascending', () => {
  expect(visibleZones(ZONES, '', true, DEFAULT_ZONE_LIST_SORT).map((zone) => zone.id)).toEqual([
    3, 1, 2,
  ]);
  expect(visibleZones(ZONES, '', false, DEFAULT_ZONE_LIST_SORT).map((zone) => zone.id)).toEqual([
    3, 1,
  ]);
  expect(visibleZones(ZONES, 'арб', true, DEFAULT_ZONE_LIST_SORT).map((zone) => zone.id)).toEqual([
    3,
  ]);
});

test('should sort zones by priority descending and tie-break by name ascending', () => {
  const sorted = visibleZones(
    ZONES,
    '',
    true,
    `${ZONE_SORT_KEY.PRIORITY}:${HEADER_SORT_DIRECTION.DESC}`,
  );

  expect(sorted.map((zone) => zone.id)).toEqual([2, 3, 1]);
});

test('should sort zones by tariff name and area in both directions', () => {
  const mixedTariffs: ManagerZone[] = [
    makeZone({ id: 1, name: 'Центр', tariff: { id: 2, name: 'Экспресс' }, areaKm2: 24 }),
    makeZone({ id: 2, name: 'Юг', tariff: { id: 1, name: 'Базовый' }, areaKm2: 8 }),
    makeZone({ id: 3, name: 'Арбат', tariff: { id: 3, name: 'Стандарт' }, areaKm2: 15 }),
  ];

  expect(
    visibleZones(
      mixedTariffs,
      '',
      true,
      `${ZONE_SORT_KEY.TARIFF}:${HEADER_SORT_DIRECTION.ASC}`,
    ).map((zone) => zone.id),
  ).toEqual([2, 3, 1]);
  expect(
    visibleZones(mixedTariffs, '', true, `${ZONE_SORT_KEY.AREA}:${HEADER_SORT_DIRECTION.ASC}`).map(
      (zone) => zone.id,
    ),
  ).toEqual([2, 3, 1]);
  expect(
    visibleZones(mixedTariffs, '', true, `${ZONE_SORT_KEY.AREA}:${HEADER_SORT_DIRECTION.DESC}`).map(
      (zone) => zone.id,
    ),
  ).toEqual([1, 3, 2]);
});
