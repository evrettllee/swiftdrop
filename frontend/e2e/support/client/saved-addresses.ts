import type { Page } from '@playwright/test';
import {
  SAVED_ADDRESSES_API_PATHS,
  type SavedAddress,
} from '../../../src/entities/saved-address';
import { API_BASE_PATH } from '../../../src/shared/api/request-config';
import {
  handleSavedAddressItemRoute,
  handleSavedAddressesRootRoute,
  type SavedAddressesApiStub,
  sortStubAddresses,
  type StubFlags,
} from './saved-addresses-routes';

export type { SavedAddressesApiStub };

export function buildStubSavedAddress(
  addressId: number,
  overrides: Partial<SavedAddress> = {},
): SavedAddress {
  return {
    addressId,
    label: `Адрес ${addressId}`,
    city: 'Минск',
    street: 'улица Свердлова',
    house: `${addressId}`,
    apartment: null,
    latitude: 53.89 + addressId * 0.001,
    longitude: 27.54 + addressId * 0.001,
    isDefault: false,
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: `2026-11-${String(Math.min(28, addressId)).padStart(2, '0')}T10:00:00.000Z`,
    ...overrides,
  };
}

export async function stubSavedAddressesApi(
  page: Page,
  initial: readonly SavedAddress[] = [],
): Promise<SavedAddressesApiStub> {
  const nextIdRef = { current: initial.reduce((max, item) => Math.max(max, item.addressId), 0) + 1 };
  const flags: StubFlags = { getError: null, deleteError: null, nextConflict: false };
  const state: SavedAddressesApiStub = {
    items: sortStubAddresses(initial),
    createCalls: 0,
    patchPayloads: [],
    deleteCalls: 0,
    setGetErrorOnce: (status = 500) => {
      flags.getError = status;
    },
    setDeleteErrorOnce: (status = 500) => {
      flags.deleteError = status;
    },
    setNextCreateConflict: () => {
      flags.nextConflict = true;
    },
  };

  await page.route(`**${API_BASE_PATH}${SAVED_ADDRESSES_API_PATHS.ROOT}`, (route) =>
    handleSavedAddressesRootRoute(route, state, flags, nextIdRef),
  );
  await page.route(`**${API_BASE_PATH}${SAVED_ADDRESSES_API_PATHS.ROOT}/*`, (route) =>
    handleSavedAddressItemRoute(route, state, flags),
  );

  return state;
}
