import { expect, test } from '@playwright/test';
import {
  type SavedAddress,
  createSavedAddressSchema,
  savedAddressListSchema,
  savedAddressSchema,
  updateSavedAddressSchema,
} from '../api/saved-address-schemas';
import { SAVED_ADDRESSES_MAX_COUNT } from '../config/saved-address';
import {
  formatSavedAddressFieldText,
  formatSavedAddressLine,
  hasEquivalentSavedAddress,
  isEquivalentSavedAddress,
  sortSavedAddresses,
} from '../lib/format-saved-address';
import { mergeUpdatedSavedAddress } from './saved-addresses-loader';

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

test('should validate SavedAddress responses and reject malformed payloads', () => {
  const valid = savedAddressSchema.parse(makeAddress({ label: null, apartment: null }));
  expect(valid.label).toBeNull();
  expect(valid.apartment).toBeNull();

  const invalid = savedAddressListSchema.safeParse([{ addressId: 'bad' }]);
  expect(invalid.success).toBe(false);
});

test('should normalize clearable text fields and reject unsupported fields in strict DTOs', () => {
  const created = createSavedAddressSchema.parse({
    label: '   ',
    city: 'Минск',
    street: 'улица Свердлова',
    house: '13а',
    apartment: '  ',
    latitude: 53.8945,
    longitude: 27.5486,
    isDefault: false,
  });
  expect(created.label).toBeNull();
  expect(created.apartment).toBeNull();

  expect(
    createSavedAddressSchema.safeParse({
      city: 'Минск',
      street: 'улица Свердлова',
      house: '13а',
      latitude: 53.8945,
      longitude: 27.5486,
      entrance: '2',
    }).success,
  ).toBe(false);
  expect(updateSavedAddressSchema.safeParse({ addressId: 1, city: 'Минск' }).success).toBe(false);
  expect(updateSavedAddressSchema.safeParse({ userId: 5, isDefault: true }).success).toBe(false);
  expect(updateSavedAddressSchema.safeParse({}).success).toBe(false);
});

test('should format saved addresses cleanly, sort default first, and clear old default on merge', () => {
  const regular = makeAddress({ addressId: 1, isDefault: false });
  const firstDefault = makeAddress({
    addressId: 2,
    label: null,
    street: 'улица Тимирязева',
    house: '65а',
    apartment: null,
    isDefault: true,
    updatedAt: '2026-10-01T10:00:00.000Z',
  });
  const newerRegular = makeAddress({ addressId: 3, updatedAt: '2026-12-01T10:00:00.000Z' });

  expect(formatSavedAddressLine(regular)).toBe('г. Минск, улица Свердлова, 13а, кв. 12');
  expect(formatSavedAddressLine(firstDefault)).toBe('г. Минск, улица Тимирязева, 65а');
  expect(formatSavedAddressFieldText(firstDefault)).toBe('улица Тимирязева 65а');
  expect(SAVED_ADDRESSES_MAX_COUNT).toBe(20);

  const sorted = sortSavedAddresses([regular, newerRegular, firstDefault]);
  expect(sorted.map((item) => item.addressId)).toEqual([2, 3, 1]);

  const promoted = mergeUpdatedSavedAddress(sorted, { ...regular, isDefault: true });
  expect(promoted.filter((item) => item.isDefault).map((item) => item.addressId)).toEqual([1]);

  const removedDefault = mergeUpdatedSavedAddress(promoted, { ...regular, isDefault: false });
  expect(removedDefault.some((item) => item.isDefault)).toBe(false);
});

test('should detect equivalent saved addresses by normalized parts or close coordinates', () => {
  const existing = makeAddress({
    city: 'Минск',
    street: 'улица Свердлова',
    house: '13а',
    apartment: '12',
    latitude: 53.8945,
    longitude: 27.5486,
  });

  expect(
    isEquivalentSavedAddress(existing, {
      city: '  минск ',
      street: 'Улица   Свердлова',
      house: '13А',
      apartment: '12',
      latitude: 53.91,
      longitude: 27.56,
    }),
  ).toBe(true);

  expect(
    isEquivalentSavedAddress(existing, {
      city: 'Минск',
      street: 'ул. Свердлова',
      house: '13а',
      apartment: '12',
      latitude: 53.894501,
      longitude: 27.548601,
    }),
  ).toBe(true);

  expect(
    hasEquivalentSavedAddress([existing], {
      city: 'Минск',
      street: 'улица Свердлова',
      house: '13а',
      apartment: '99',
      latitude: 53.8945,
      longitude: 27.5486,
    }),
  ).toBe(false);
});
