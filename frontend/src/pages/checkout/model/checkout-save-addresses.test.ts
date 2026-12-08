import { expect, test } from '@playwright/test';
import type { CreateSavedAddressInput, SavedAddress } from '@/entities/saved-address';
import { ApiError, HTTP_STATUS } from '@/shared/api';
import { ROUTE_POINT } from '@/shared/config';
import {
  canOfferSavePoint,
  collectAddressesToSave,
  persistCheckedCheckoutAddresses,
} from './checkout-save-addresses';

function makeSavedAddress(overrides: Partial<SavedAddress> = {}): SavedAddress {
  return {
    addressId: 1,
    label: 'Дом',
    city: 'Минск',
    street: 'улица Свердлова',
    house: '11',
    apartment: null,
    latitude: 53.8935,
    longitude: 27.5472,
    isDefault: false,
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
    ...overrides,
  };
}

const VALID_POINT = {
  point: { latitude: 53.9065, longitude: 27.454 },
  parts: { city: 'Минск', street: 'проспект Притыцкого', house: '83' },
  apartment: '402',
};

test('should offer saving only for clients with valid new geocoded points', () => {
  const saved = [makeSavedAddress()];

  expect(canOfferSavePoint(false, [], VALID_POINT)).toBe(false);
  expect(canOfferSavePoint(true, [], { point: null, parts: null, apartment: '' })).toBe(false);
  expect(
    canOfferSavePoint(true, [], {
      point: VALID_POINT.point,
      parts: { city: 'Минск', street: 'проспект Притыцкого', house: null },
      apartment: '',
    }),
  ).toBe(false);

  expect(
    canOfferSavePoint(true, saved, {
      point: { latitude: 53.8935, longitude: 27.5472 },
      parts: { city: 'Минск', street: 'улица Свердлова', house: '11' },
      apartment: '',
    }),
  ).toBe(false);

  expect(canOfferSavePoint(true, saved, VALID_POINT)).toBe(true);
});

test('should deduplicate identical pickup and delivery entries and skip existing saved items', () => {
  const existing = [makeSavedAddress()];
  const result = collectAddressesToSave(
    [
      { kind: ROUTE_POINT.PICKUP, checked: true, snapshot: VALID_POINT },
      { kind: ROUTE_POINT.DELIVERY, checked: true, snapshot: VALID_POINT },
    ],
    existing,
  );

  expect(result).toEqual([
    {
      label: null,
      city: 'Минск',
      street: 'проспект Притыцкого',
      house: '83',
      apartment: '402',
      latitude: 53.9065,
      longitude: 27.454,
      isDefault: false,
    },
  ]);

  const skippedExisting = collectAddressesToSave(
    [
      {
        kind: ROUTE_POINT.PICKUP,
        checked: true,
        snapshot: {
          point: { latitude: 53.8935, longitude: 27.5472 },
          parts: { city: 'Минск', street: 'улица Свердлова', house: '11' },
          apartment: '',
        },
      },
    ],
    existing,
  );
  expect(skippedExisting).toEqual([]);
});

test('should never block checkout when saving hits limit conflict or network failure', async () => {
  const createdPayloads: CreateSavedAddressInput[] = [];
  let reloaded = 0;
  let resetCalls = 0;

  await persistCheckedCheckoutAddresses({
    isClient: true,
    entries: [{ kind: ROUTE_POINT.PICKUP, checked: true, snapshot: VALID_POINT }],
    getExistingItems: () => [],
    ensureLoaded: async () => undefined,
    createItem: async (input) => {
      createdPayloads.push(input);
      throw new ApiError(HTTP_STATUS.CONFLICT, 'Limit reached');
    },
    reloadCache: async () => {
      reloaded += 1;
    },
    resetSavedFlags: () => {
      resetCalls += 1;
    },
  });

  expect(createdPayloads).toHaveLength(1);
  expect(reloaded).toBe(0);
  expect(resetCalls).toBe(0);

  await persistCheckedCheckoutAddresses({
    isClient: true,
    entries: [{ kind: ROUTE_POINT.DELIVERY, checked: true, snapshot: VALID_POINT }],
    getExistingItems: () => [],
    ensureLoaded: async () => undefined,
    createItem: async (input) => makeSavedAddress({ ...input, addressId: 99, label: null }),
    reloadCache: async () => {
      reloaded += 1;
    },
    resetSavedFlags: () => {
      resetCalls += 1;
    },
  });

  expect(reloaded).toBe(1);
  expect(resetCalls).toBe(1);
});
