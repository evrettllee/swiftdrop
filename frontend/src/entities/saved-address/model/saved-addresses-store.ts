import { useEffect } from 'react';
import { create } from 'zustand';
import { ApiError, HTTP_STATUS } from '@/shared/api';
import { AUTH_STATUS, ROLE, useAuthStore } from '@/shared/session';
import {
  createSavedAddress,
  deleteSavedAddress,
  listSavedAddresses,
  updateSavedAddress,
} from '../api/saved-address-api';
import type {
  CreateSavedAddressInput,
  SavedAddress,
  UpdateSavedAddressInput,
} from '../api/saved-address-schemas';
import {
  clearInFlightAddressLoad,
  executeSavedAddressesLoad,
  mergeUpdatedSavedAddress,
  SAVED_ADDRESSES_STATUS,
  type SavedAddressesFetcher,
  type SavedAddressesStatus,
} from './saved-addresses-loader';

export { SAVED_ADDRESSES_STATUS, type SavedAddressesStatus };

type SavedAddressesState = {
  items: SavedAddress[];
  status: SavedAddressesStatus;
  errorMessage: string | null;
  loadToken: number;
  ensureLoaded: () => Promise<void>;
  reload: () => Promise<void>;
  loadWith: (fetcher: SavedAddressesFetcher) => Promise<void>;
  createItem: (input: CreateSavedAddressInput) => Promise<SavedAddress | null>;
  updateItem: (addressId: number, input: UpdateSavedAddressInput) => Promise<SavedAddress | null>;
  deleteItem: (addressId: number) => Promise<boolean>;
};

const INITIAL_DATA = {
  items: [] as SavedAddress[],
  status: SAVED_ADDRESSES_STATUS.IDLE as SavedAddressesStatus,
  errorMessage: null as string | null,
};

type StoreSetter = (updater: (state: SavedAddressesState) => Partial<SavedAddressesState>) => void;

async function handleCreateItem(
  input: CreateSavedAddressInput,
  set: StoreSetter,
  reload: () => Promise<void>,
): Promise<SavedAddress | null> {
  const requestEpoch = useAuthStore.getState().sessionEpoch;
  try {
    const created = await createSavedAddress(input);
    if (useAuthStore.getState().sessionEpoch !== requestEpoch) {
      return null;
    }
    set((state) => ({
      items: mergeUpdatedSavedAddress(state.items, created),
      status: SAVED_ADDRESSES_STATUS.READY,
      errorMessage: null,
    }));
    return created;
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status === HTTP_STATUS.CONFLICT &&
      useAuthStore.getState().sessionEpoch === requestEpoch
    ) {
      void reload();
    }
    throw error;
  }
}

async function handleUpdateItem(
  addressId: number,
  input: UpdateSavedAddressInput,
  set: StoreSetter,
): Promise<SavedAddress | null> {
  const requestEpoch = useAuthStore.getState().sessionEpoch;
  const updated = await updateSavedAddress(addressId, input);
  if (useAuthStore.getState().sessionEpoch !== requestEpoch) {
    return null;
  }
  set((state) => ({
    items: mergeUpdatedSavedAddress(state.items, updated),
    status: SAVED_ADDRESSES_STATUS.READY,
    errorMessage: null,
  }));
  return updated;
}

async function handleDeleteItem(addressId: number, set: StoreSetter): Promise<boolean> {
  const requestEpoch = useAuthStore.getState().sessionEpoch;
  await deleteSavedAddress(addressId);
  if (useAuthStore.getState().sessionEpoch !== requestEpoch) {
    return false;
  }
  set((state) => ({
    items: state.items.filter((item) => item.addressId !== addressId),
    status: SAVED_ADDRESSES_STATUS.READY,
    errorMessage: null,
  }));
  return true;
}

export const useSavedAddressesStore = create<SavedAddressesState>()((set, get) => ({
  ...INITIAL_DATA,
  loadToken: 0,
  ensureLoaded: () =>
    get().status === SAVED_ADDRESSES_STATUS.READY
      ? Promise.resolve()
      : executeSavedAddressesLoad(listSavedAddresses, set, get),
  reload: () => {
    clearInFlightAddressLoad();
    return executeSavedAddressesLoad(listSavedAddresses, set, get);
  },
  loadWith: (fetcher) => executeSavedAddressesLoad(fetcher, set, get),
  createItem: (input) => handleCreateItem(input, set, () => get().reload()),
  updateItem: (addressId, input) => handleUpdateItem(addressId, input, set),
  deleteItem: (addressId) => handleDeleteItem(addressId, set),
}));

export function resetSavedAddressesStore(): void {
  clearInFlightAddressLoad();
  useSavedAddressesStore.setState((state) => ({
    ...INITIAL_DATA,
    loadToken: state.loadToken + 1,
  }));
}

useAuthStore.subscribe((state, previous) => {
  if (
    state.sessionEpoch !== previous.sessionEpoch ||
    state.status !== AUTH_STATUS.AUTHENTICATED ||
    state.user?.userId !== previous.user?.userId ||
    state.user?.role !== ROLE.CLIENT
  ) {
    resetSavedAddressesStore();
  }
});

export function useSavedAddresses() {
  const items = useSavedAddressesStore((state) => state.items);
  const status = useSavedAddressesStore((state) => state.status);
  const errorMessage = useSavedAddressesStore((state) => state.errorMessage);
  const ensureLoaded = useSavedAddressesStore((state) => state.ensureLoaded);
  const reload = useSavedAddressesStore((state) => state.reload);
  const userId = useAuthStore((state) => state.user?.userId ?? null);
  const role = useAuthStore((state) => state.user?.role ?? null);
  const authStatus = useAuthStore((state) => state.status);

  useEffect(() => {
    if (authStatus === AUTH_STATUS.AUTHENTICATED && userId !== null && role === ROLE.CLIENT) {
      void ensureLoaded();
    }
  }, [authStatus, userId, role, ensureLoaded]);

  return { items, status, errorMessage, reload };
}
