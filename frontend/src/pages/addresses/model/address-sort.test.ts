import { expect, test } from '@playwright/test';
import type { SavedAddress } from '@/entities/saved-address';
import { ADDRESS_SORT, resolveAddressDisplayName, sortAddressesForList } from './address-sort';

function makeAddress(overrides: Partial<SavedAddress> = {}): SavedAddress {
  return {
    addressId: 1,
    label: 'Дом',
    city: 'Минск',
    street: 'улица Свердлова',
    house: '13а',
    apartment: '12',
    latitude: 53.8945,
    longitude: 27.5486,
    isDefault: false,
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
    ...overrides,
  };
}

test('should handle empty, single-item, and non-mutating sorting', () => {
  expect(sortAddressesForList([], ADDRESS_SORT.RECENT)).toEqual([]);

  const single = makeAddress({ addressId: 5 });
  const source = [single];
  const sortedSingle = sortAddressesForList(source, ADDRESS_SORT.NAME_ASC);
  expect(sortedSingle).toEqual([single]);
  expect(sortedSingle).not.toBe(source);

  const items = [
    makeAddress({ addressId: 1, label: 'Ярмарка', updatedAt: '2026-11-01T10:00:00.000Z' }),
    makeAddress({ addressId: 2, label: 'База', updatedAt: '2026-11-03T10:00:00.000Z' }),
  ];
  const snapshot = items.map((item) => item.addressId);
  const sorted = sortAddressesForList(items, ADDRESS_SORT.NAME_ASC);

  expect(sorted.map((item) => item.addressId)).toEqual([2, 1]);
  expect(items.map((item) => item.addressId)).toEqual(snapshot);
});

test('should sort all four options with default address pinned first', () => {
  const defaultOldest = makeAddress({
    addressId: 1,
    label: 'Медицинский центр',
    isDefault: true,
    updatedAt: '2026-10-01T10:00:00.000Z',
  });
  const alphaMiddle = makeAddress({
    addressId: 2,
    label: 'Аптека',
    updatedAt: '2026-11-10T10:00:00.000Z',
  });
  const omegaNewest = makeAddress({
    addressId: 3,
    label: 'Якорь',
    updatedAt: '2026-12-01T10:00:00.000Z',
  });
  const unlabeledOlder = makeAddress({
    addressId: 4,
    label: null,
    street: 'Берута',
    house: '5',
    apartment: null,
    updatedAt: '2026-11-02T10:00:00.000Z',
  });

  const input = [alphaMiddle, omegaNewest, defaultOldest, unlabeledOlder];

  expect(sortAddressesForList(input, ADDRESS_SORT.RECENT).map((i) => i.addressId)).toEqual([
    1, 3, 2, 4,
  ]);
  expect(sortAddressesForList(input, ADDRESS_SORT.OLDEST).map((i) => i.addressId)).toEqual([
    1, 4, 2, 3,
  ]);
  expect(sortAddressesForList(input, ADDRESS_SORT.NAME_ASC).map((i) => i.addressId)).toEqual([
    1, 2, 4, 3,
  ]);
  expect(sortAddressesForList(input, ADDRESS_SORT.NAME_DESC).map((i) => i.addressId)).toEqual([
    1, 3, 4, 2,
  ]);
});

test('should sort lists without a default address and apply deterministic tie-breakers', () => {
  const first = makeAddress({
    addressId: 11,
    label: 'Офис',
    updatedAt: '2026-11-10T10:00:00.000Z',
  });
  const second = makeAddress({
    addressId: 15,
    label: 'Офис',
    updatedAt: '2026-11-10T10:00:00.000Z',
  });
  const third = makeAddress({
    addressId: 12,
    label: 'офис',
    updatedAt: '2026-11-15T10:00:00.000Z',
  });

  const list = [first, second, third];

  expect(sortAddressesForList(list, ADDRESS_SORT.RECENT).map((i) => i.addressId)).toEqual([
    12, 15, 11,
  ]);
  expect(sortAddressesForList(list, ADDRESS_SORT.OLDEST).map((i) => i.addressId)).toEqual([
    11, 15, 12,
  ]);
  expect(sortAddressesForList(list, ADDRESS_SORT.NAME_ASC).map((i) => i.addressId)).toEqual([
    12, 15, 11,
  ]);
  expect(sortAddressesForList(list, ADDRESS_SORT.NAME_DESC).map((i) => i.addressId)).toEqual([
    12, 15, 11,
  ]);
});

test('should resolve display name and keep sort accurate after create, edit, delete, and default toggle', () => {
  const unlabeled = makeAddress({ addressId: 20, label: '   ', street: 'Орловская', house: '10' });
  expect(resolveAddressDisplayName(unlabeled)).toBe('г. Минск, Орловская, 10, кв. 12');

  const home = makeAddress({
    addressId: 1,
    label: 'Дом',
    isDefault: true,
    updatedAt: '2026-11-01T10:00:00.000Z',
  });
  const work = makeAddress({
    addressId: 2,
    label: 'Работа',
    isDefault: false,
    updatedAt: '2026-11-02T10:00:00.000Z',
  });

  let items: SavedAddress[] = [home, work];
  expect(sortAddressesForList(items, ADDRESS_SORT.NAME_ASC).map((i) => i.addressId)).toEqual([
    1, 2,
  ]);

  const alphaWork = { ...work, label: 'Автобаза', updatedAt: '2026-11-05T10:00:00.000Z' };
  items = items.map((item) => (item.addressId === alphaWork.addressId ? alphaWork : item));
  expect(sortAddressesForList(items, ADDRESS_SORT.NAME_ASC).map((i) => i.addressId)).toEqual([
    1, 2,
  ]);

  const promotedWork = { ...alphaWork, isDefault: true, updatedAt: '2026-11-06T10:00:00.000Z' };
  items = items.map((item) =>
    item.addressId === promotedWork.addressId ? promotedWork : { ...item, isDefault: false },
  );
  expect(sortAddressesForList(items, ADDRESS_SORT.RECENT).map((i) => i.addressId)).toEqual([2, 1]);
  expect(items.filter((i) => i.isDefault)).toHaveLength(1);

  items = items.filter((i) => i.addressId !== 2);
  expect(sortAddressesForList(items, ADDRESS_SORT.NAME_DESC).map((i) => i.addressId)).toEqual([1]);
});
