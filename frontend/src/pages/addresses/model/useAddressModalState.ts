import { useCallback, useRef, useState } from 'react';
import type { SavedAddress } from '@/entities/saved-address';
import { useOnSessionChange } from '@/shared/session';
import type { AddressDialogState } from './address-mutations';

export type AddressModalState = {
  dialog: AddressDialogState;
  deleteTarget: SavedAddress | null;
  actionError: string | null;
  formError: string | null;
  deleteError: string | null;
  isSaving: boolean;
  isDeleting: boolean;
  busyDefaultId: number | null;
};

const INITIAL_MODAL_STATE: AddressModalState = {
  dialog: { kind: 'closed' },
  deleteTarget: null,
  actionError: null,
  formError: null,
  deleteError: null,
  isSaving: false,
  isDeleting: false,
  busyDefaultId: null,
};

export function useAddressModalState(isAtLimit: boolean, onSessionReset: () => void) {
  const [modal, setModal] = useState<AddressModalState>(INITIAL_MODAL_STATE);
  const isSavingRef = useRef(false);
  const isDeletingRef = useRef(false);
  const isDefaultBusyRef = useRef(false);

  const patch = useCallback((next: Partial<AddressModalState>) => {
    setModal((current) => ({ ...current, ...next }));
  }, []);

  const resetAll = useCallback(() => {
    isSavingRef.current = false;
    isDeletingRef.current = false;
    isDefaultBusyRef.current = false;
    setModal(INITIAL_MODAL_STATE);
    onSessionReset();
  }, [onSessionReset]);

  useOnSessionChange(resetAll);

  const openCreate = useCallback(() => {
    if (!isAtLimit && !isSavingRef.current) {
      patch({ dialog: { kind: 'create' }, formError: null, actionError: null });
    }
  }, [isAtLimit, patch]);

  const openEdit = useCallback(
    (address: SavedAddress) => {
      if (!isSavingRef.current) {
        patch({ dialog: { kind: 'edit', address }, formError: null, actionError: null });
      }
    },
    [patch],
  );

  const closeFormDialog = useCallback(() => {
    if (!isSavingRef.current) {
      patch({ dialog: { kind: 'closed' }, formError: null });
    }
  }, [patch]);

  return {
    modal,
    patch,
    isSavingRef,
    isDeletingRef,
    isDefaultBusyRef,
    openCreate,
    openEdit,
    closeFormDialog,
  };
}
