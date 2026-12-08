import type { RefObject } from 'react';
import type {
  CreateSavedAddressInput,
  SavedAddress,
  UpdateSavedAddressInput,
} from '@/entities/saved-address';
import { API_ERROR_MESSAGES, getApiErrorMessage } from '@/shared/api';
import { useAuthStore } from '@/shared/session';
import { showToast } from '@/shared/ui/toast';
import { ADDRESSES_TEXTS, ADDRESSES_TOAST_KEYS } from '../config/texts';
import {
  type AddressFormValues,
  buildSavedAddressCreateInput,
  buildSavedAddressUpdateInput,
} from './address-form';

export type AddressDialogState =
  { kind: 'closed' } | { kind: 'create' } | { kind: 'edit'; address: SavedAddress };

type SaveOutcome = 'created' | 'updated' | 'unchanged' | 'stale';

function notifySavedSuccess(outcome: 'created' | 'updated'): void {
  if (typeof window === 'undefined') {
    return;
  }

  showToast({
    key: ADDRESSES_TOAST_KEYS.SAVED_ADDRESS,
    variant: 'success',
    title:
      outcome === 'created'
        ? ADDRESSES_TEXTS.TOAST_CREATED_TITLE
        : ADDRESSES_TEXTS.TOAST_UPDATED_TITLE,
    text:
      outcome === 'created'
        ? ADDRESSES_TEXTS.TOAST_CREATED_TEXT
        : ADDRESSES_TEXTS.TOAST_UPDATED_TEXT,
  });
}

async function performSaveRequest(params: {
  dialog: AddressDialogState;
  values: AddressFormValues;
  requestEpoch: number;
  createItem: (input: CreateSavedAddressInput) => Promise<SavedAddress | null>;
  updateItem: (addressId: number, input: UpdateSavedAddressInput) => Promise<SavedAddress | null>;
}): Promise<SaveOutcome> {
  if (params.dialog.kind === 'create') {
    const payload = buildSavedAddressCreateInput(params.values);
    const created = payload === null ? null : await params.createItem(payload);
    return created !== null && useAuthStore.getState().sessionEpoch === params.requestEpoch
      ? 'created'
      : 'stale';
  }

  if (params.dialog.kind === 'edit') {
    const patch = buildSavedAddressUpdateInput(params.dialog.address, params.values);
    if (patch === null) {
      return 'unchanged';
    }
    const updated = await params.updateItem(params.dialog.address.addressId, patch);
    return updated !== null && useAuthStore.getState().sessionEpoch === params.requestEpoch
      ? 'updated'
      : 'stale';
  }

  return 'stale';
}

export async function runSaveAddress(params: {
  dialog: AddressDialogState;
  values: AddressFormValues;
  isSavingRef: RefObject<boolean>;
  setIsSaving: (saving: boolean) => void;
  setFormError: (message: string | null) => void;
  closeDialog: () => void;
  createItem: (input: CreateSavedAddressInput) => Promise<SavedAddress | null>;
  updateItem: (addressId: number, input: UpdateSavedAddressInput) => Promise<SavedAddress | null>;
}): Promise<void> {
  if (params.isSavingRef.current || params.dialog.kind === 'closed') {
    return;
  }

  const requestEpoch = useAuthStore.getState().sessionEpoch;
  params.isSavingRef.current = true;
  params.setIsSaving(true);
  params.setFormError(null);

  let outcome: SaveOutcome = 'stale';
  try {
    outcome = await performSaveRequest({ ...params, requestEpoch });
  } catch (error) {
    if (useAuthStore.getState().sessionEpoch === requestEpoch) {
      params.setFormError(getApiErrorMessage(error, API_ERROR_MESSAGES.GENERIC));
    }
  } finally {
    params.isSavingRef.current = false;
    if (useAuthStore.getState().sessionEpoch === requestEpoch) {
      params.setIsSaving(false);
    }
  }

  if (outcome === 'unchanged' || outcome === 'created' || outcome === 'updated') {
    params.closeDialog();
  }
  if (outcome === 'created' || outcome === 'updated') {
    notifySavedSuccess(outcome);
  }
}
