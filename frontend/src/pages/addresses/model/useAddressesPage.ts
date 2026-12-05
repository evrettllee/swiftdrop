import { useCallback, useMemo, useState } from 'react';
import {
  type SavedAddress,
  SAVED_ADDRESSES_MAX_COUNT,
  useSavedAddresses,
  useSavedAddressesStore,
} from '@/entities/saved-address';
import type { AddressFormValues } from './address-form';
import {
  type AddressDialogState,
  runDeleteAddress,
  runSaveAddress,
  runToggleDefaultAddress,
} from './address-mutations';
import { ADDRESS_SORT, type AddressSort, sortAddressesForList } from './address-sort';
import { useAddressModalState } from './useAddressModalState';

export type { AddressDialogState };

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
      if (!ctrl.isDeletingRef.current) {
        ctrl.patch({ deleteTarget: null, deleteError: null });
      }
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
  const [sort, setSort] = useState<AddressSort>(ADDRESS_SORT.RECENT);
  const isAtLimit = items.length >= SAVED_ADDRESSES_MAX_COUNT;
  const resetSort = useCallback(() => setSort(ADDRESS_SORT.RECENT), []);
  const ctrl = useAddressModalState(isAtLimit, resetSort);
  const sortedItems = useMemo(() => sortAddressesForList(items, sort), [items, sort]);

  return {
    items: sortedItems,
    totalCount: items.length,
    sort,
    setSort,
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
