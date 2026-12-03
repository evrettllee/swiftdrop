import { useCallback, useRef, useState } from 'react';
import {
  type SavedAddress,
  SAVED_ADDRESSES_MAX_COUNT,
  useSavedAddresses,
  useSavedAddressesStore,
} from '@/entities/saved-address';
import { useOnSessionChange } from '@/shared/session';
import type { AddressFormValues } from './address-form';
import {
  type AddressDialogState,
  runDeleteAddress,
  runSaveAddress,
  runToggleDefaultAddress,
} from './address-mutations';

export type { AddressDialogState };

type ModalState = {
  dialog: AddressDialogState;
  deleteTarget: SavedAddress | null;
  actionError: string | null;
  formError: string | null;
  deleteError: string | null;
  isSaving: boolean;
  isDeleting: boolean;
  busyDefaultId: number | null;
};

const INITIAL_MODAL_STATE: ModalState = {
  dialog: { kind: 'closed' },
  deleteTarget: null,
  actionError: null,
  formError: null,
  deleteError: null,
  isSaving: false,
  isDeleting: false,
  busyDefaultId: null,
};

function useAddressModalState(isAtLimit: boolean) {
  const [modal, setModal] = useState<ModalState>(INITIAL_MODAL_STATE);
  const isSavingRef = useRef(false);
  const isDeletingRef = useRef(false);
  const isDefaultBusyRef = useRef(false);

  const patch = useCallback((next: Partial<ModalState>) => {
    setModal((current) => ({ ...current, ...next }));
  }, []);

  const resetAll = useCallback(() => {
    isSavingRef.current = false;
    isDeletingRef.current = false;
    isDefaultBusyRef.current = false;
    setModal(INITIAL_MODAL_STATE);
  }, []);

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
    if (!isSavingRef.current) patch({ dialog: { kind: 'closed' }, formError: null });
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

function buildActionHandlers(
  ctrl: ReturnType<typeof useAddressModalState>,
  store: Pick<
    ReturnType<typeof useSavedAddressesStore.getState>,
    'createItem' | 'updateItem' | 'deleteItem'
  >,
) {
  return {
    submitForm: (values: AddressFormValues) =>
      runSaveAddress({
        dialog: ctrl.modal.dialog,
        values,
        isSavingRef: ctrl.isSavingRef,
        setIsSaving: (isSaving) => ctrl.patch({ isSaving }),
        setFormError: (formError) => ctrl.patch({ formError }),
        closeDialog: ctrl.closeFormDialog,
        createItem: store.createItem,
        updateItem: store.updateItem,
      }),
    toggleDefault: (address: SavedAddress, nextDefault: boolean) =>
      runToggleDefaultAddress({
        address,
        nextDefault,
        isDefaultBusyRef: ctrl.isDefaultBusyRef,
        setBusyDefaultId: (busyDefaultId) => ctrl.patch({ busyDefaultId }),
        setActionError: (actionError) => ctrl.patch({ actionError }),
        updateItem: store.updateItem,
      }),
    requestDelete: (address: SavedAddress) => {
      if (!ctrl.isDeletingRef.current) {
        ctrl.patch({ deleteTarget: address, deleteError: null, actionError: null });
      }
    },
    cancelDelete: () => {
      if (!ctrl.isDeletingRef.current) ctrl.patch({ deleteTarget: null, deleteError: null });
    },
    confirmDelete: () =>
      runDeleteAddress({
        deleteTarget: ctrl.modal.deleteTarget,
        isDeletingRef: ctrl.isDeletingRef,
        setIsDeleting: (isDeleting) => ctrl.patch({ isDeleting }),
        setDeleteError: (deleteError) => ctrl.patch({ deleteError }),
        clearDeleteTarget: () => ctrl.patch({ deleteTarget: null }),
        deleteItem: store.deleteItem,
      }),
  };
}

export function useAddressesPage() {
  const { items, status, errorMessage, reload } = useSavedAddresses();
  const createItem = useSavedAddressesStore((state) => state.createItem);
  const updateItem = useSavedAddressesStore((state) => state.updateItem);
  const deleteItem = useSavedAddressesStore((state) => state.deleteItem);
  const isAtLimit = items.length >= SAVED_ADDRESSES_MAX_COUNT;
  const ctrl = useAddressModalState(isAtLimit);

  return {
    items,
    status,
    errorMessage,
    isAtLimit,
    ...ctrl.modal,
    reload,
    openCreate: ctrl.openCreate,
    openEdit: ctrl.openEdit,
    closeFormDialog: ctrl.closeFormDialog,
    ...buildActionHandlers(ctrl, { createItem, updateItem, deleteItem }),
  };
}
