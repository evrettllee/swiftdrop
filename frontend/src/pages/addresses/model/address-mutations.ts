import type { RefObject } from 'react';
import type { SavedAddress, UpdateSavedAddressInput } from '@/entities/saved-address';
import { API_ERROR_MESSAGES, getApiErrorMessage } from '@/shared/api';
import { useAuthStore } from '@/shared/session';
import { showToast } from '@/shared/ui/toast';
import { ADDRESSES_TEXTS, ADDRESSES_TOAST_KEYS } from '../config/texts';

export { type AddressDialogState, runSaveAddress } from './address-save-action';

function notifyInfo(title: string, text: string): void {
  if (typeof window === 'undefined') {
    return;
  }

  showToast({ key: ADDRESSES_TOAST_KEYS.SAVED_ADDRESS, variant: 'info', title, text });
}

export async function runToggleDefaultAddress(params: {
  address: SavedAddress;
  nextDefault: boolean;
  isDefaultBusyRef: RefObject<boolean>;
  setBusyDefaultId: (addressId: number | null) => void;
  setActionError: (message: string | null) => void;
  updateItem: (addressId: number, input: UpdateSavedAddressInput) => Promise<SavedAddress | null>;
}): Promise<void> {
  if (params.isDefaultBusyRef.current) {
    return;
  }

  const requestEpoch = useAuthStore.getState().sessionEpoch;
  params.isDefaultBusyRef.current = true;
  params.setBusyDefaultId(params.address.addressId);
  params.setActionError(null);

  let updated: SavedAddress | null = null;
  try {
    updated = await params.updateItem(params.address.addressId, { isDefault: params.nextDefault });
  } catch (error) {
    if (useAuthStore.getState().sessionEpoch === requestEpoch) {
      params.setActionError(getApiErrorMessage(error, API_ERROR_MESSAGES.GENERIC));
    }
  } finally {
    params.isDefaultBusyRef.current = false;
    if (useAuthStore.getState().sessionEpoch === requestEpoch) {
      params.setBusyDefaultId(null);
    }
  }

  if (updated !== null && useAuthStore.getState().sessionEpoch === requestEpoch) {
    notifyInfo(
      params.nextDefault
        ? ADDRESSES_TEXTS.TOAST_DEFAULT_SET_TITLE
        : ADDRESSES_TEXTS.TOAST_DEFAULT_REMOVED_TITLE,
      params.nextDefault
        ? ADDRESSES_TEXTS.TOAST_DEFAULT_SET_TEXT
        : ADDRESSES_TEXTS.TOAST_DEFAULT_REMOVED_TEXT,
    );
  }
}

export async function runDeleteAddress(params: {
  deleteTarget: SavedAddress | null;
  isDeletingRef: RefObject<boolean>;
  setIsDeleting: (deleting: boolean) => void;
  setDeleteError: (message: string | null) => void;
  clearDeleteTarget: () => void;
  deleteItem: (addressId: number) => Promise<boolean>;
}): Promise<void> {
  if (params.isDeletingRef.current || params.deleteTarget === null) {
    return;
  }

  const requestEpoch = useAuthStore.getState().sessionEpoch;
  params.isDeletingRef.current = true;
  params.setIsDeleting(true);
  params.setDeleteError(null);

  let removed = false;
  try {
    removed = await params.deleteItem(params.deleteTarget.addressId);
  } catch (error) {
    if (useAuthStore.getState().sessionEpoch === requestEpoch) {
      params.setDeleteError(getApiErrorMessage(error, API_ERROR_MESSAGES.GENERIC));
    }
  } finally {
    params.isDeletingRef.current = false;
    if (useAuthStore.getState().sessionEpoch === requestEpoch) {
      params.setIsDeleting(false);
    }
  }

  if (removed && useAuthStore.getState().sessionEpoch === requestEpoch) {
    params.clearDeleteTarget();
    notifyInfo(ADDRESSES_TEXTS.TOAST_DELETED_TITLE, ADDRESSES_TEXTS.TOAST_DELETED_TEXT);
  }
}
