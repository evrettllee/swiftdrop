import { API_ERROR_MESSAGES, getApiErrorMessage, type HttpOptions } from '@/shared/api';
import { AUTH_STATUS, ROLE, useAuthStore } from '@/shared/session';
import type { SavedAddress } from '../api/saved-address-schemas';
import { sortSavedAddresses } from '../lib/format-saved-address';

export const SAVED_ADDRESSES_STATUS = {
  IDLE: 'idle',
  LOADING: 'loading',
  READY: 'ready',
  ERROR: 'error',
} as const;

export type SavedAddressesStatus =
  (typeof SAVED_ADDRESSES_STATUS)[keyof typeof SAVED_ADDRESSES_STATUS];

export type SavedAddressesFetcher = (options: HttpOptions) => Promise<SavedAddress[]>;

export type SavedAddressesLoadSlice = {
  items: SavedAddress[];
  status: SavedAddressesStatus;
  errorMessage: string | null;
  loadToken: number;
};

let activeAbortController: AbortController | null = null;
let inFlightLoad: Promise<void> | null = null;
let inFlightLoadEpoch: number | null = null;

export function isClientSession(): boolean {
  const { status, user } = useAuthStore.getState();

  return status === AUTH_STATUS.AUTHENTICATED && user?.role === ROLE.CLIENT;
}

export function clearInFlightAddressLoad(): void {
  activeAbortController?.abort();
  activeAbortController = null;
  inFlightLoad = null;
  inFlightLoadEpoch = null;
}

export function mergeUpdatedSavedAddress(
  items: readonly SavedAddress[],
  updated: SavedAddress,
): SavedAddress[] {
  const next = items.map((item) => {
    if (item.addressId === updated.addressId) {
      return updated;
    }

    return updated.isDefault && item.isDefault ? { ...item, isDefault: false } : item;
  });

  if (!items.some((item) => item.addressId === updated.addressId)) {
    next.push(updated);
  }

  return sortSavedAddresses(next);
}

async function runFetchTask(params: {
  fetcher: SavedAddressesFetcher;
  controller: AbortController;
  requestEpoch: number;
  nextToken: number;
  set: (updater: (state: SavedAddressesLoadSlice) => Partial<SavedAddressesLoadSlice>) => void;
  get: () => SavedAddressesLoadSlice;
}): Promise<void> {
  const isStale = () =>
    params.controller.signal.aborted ||
    useAuthStore.getState().sessionEpoch !== params.requestEpoch ||
    params.get().loadToken !== params.nextToken;

  try {
    const list = await params.fetcher({ signal: params.controller.signal });
    if (!isStale()) {
      params.set(() => ({
        items: sortSavedAddresses(list),
        status: SAVED_ADDRESSES_STATUS.READY,
        errorMessage: null,
      }));
    }
  } catch (error) {
    if (!isStale()) {
      params.set(() => ({
        status: SAVED_ADDRESSES_STATUS.ERROR,
        errorMessage: getApiErrorMessage(error, API_ERROR_MESSAGES.GENERIC),
      }));
    }
  } finally {
    if (inFlightLoadEpoch === params.requestEpoch) {
      inFlightLoad = null;
      inFlightLoadEpoch = null;
    }
  }
}

export function executeSavedAddressesLoad(
  fetcher: SavedAddressesFetcher,
  set: (updater: (state: SavedAddressesLoadSlice) => Partial<SavedAddressesLoadSlice>) => void,
  get: () => SavedAddressesLoadSlice,
): Promise<void> {
  if (!isClientSession()) {
    return Promise.resolve();
  }

  const requestEpoch = useAuthStore.getState().sessionEpoch;
  if (inFlightLoad !== null && inFlightLoadEpoch === requestEpoch) {
    return inFlightLoad;
  }

  activeAbortController?.abort();
  const controller = new AbortController();
  activeAbortController = controller;
  const nextToken = get().loadToken + 1;
  set(() => ({ status: SAVED_ADDRESSES_STATUS.LOADING, errorMessage: null, loadToken: nextToken }));

  const task = runFetchTask({ fetcher, controller, requestEpoch, nextToken, set, get });
  inFlightLoad = task;
  inFlightLoadEpoch = requestEpoch;

  return task;
}
