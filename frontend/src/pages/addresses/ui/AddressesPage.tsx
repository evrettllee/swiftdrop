import { MapPinIcon, PlusIcon } from '@phosphor-icons/react';
import { SAVED_ADDRESSES_STATUS } from '@/entities/saved-address';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { ADDRESSES_TEXTS } from '../config/texts';
import { useAddressesPage } from '../model/useAddressesPage';
import { AddressFormDialog } from './AddressFormDialog';
import {
  AddressesHeader,
  AddressesListSection,
  AddressesSkeleton,
  AddressesToolbar,
} from './AddressesSections';
import { DeleteAddressDialog } from './DeleteAddressDialog';

export function AddressesPage() {
  const state = useAddressesPage();
  const isReady = state.status === SAVED_ADDRESSES_STATUS.READY;
  const isEmpty = isReady && state.totalCount === 0;
  const isLoading = state.status === SAVED_ADDRESSES_STATUS.LOADING && state.totalCount === 0;
  const isLoadError = state.status === SAVED_ADDRESSES_STATUS.ERROR && state.totalCount === 0;

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <AddressesHeader
        count={state.totalCount}
        isReady={isReady}
        isEmpty={isEmpty}
        isAtLimit={state.isAtLimit}
        onAdd={state.openCreate}
      />
      {isLoading ? <AddressesSkeleton /> : null}
      {isLoadError ? (
        <InlineAlert variant="error">
          <div className="flex flex-col gap-3">
            <span>{state.errorMessage}</span>
            <div>
              <Button variant="secondary" onClick={() => void state.reload()}>
                {ADDRESSES_TEXTS.RETRY}
              </Button>
            </div>
          </div>
        </InlineAlert>
      ) : null}
      {state.actionError === null ? null : (
        <InlineAlert variant="error">{state.actionError}</InlineAlert>
      )}
      {state.isAtLimit ? (
        <InlineAlert variant="warning" title={ADDRESSES_TEXTS.LIMIT_TITLE}>
          {ADDRESSES_TEXTS.LIMIT_TEXT}
        </InlineAlert>
      ) : null}
      {isEmpty ? (
        <EmptyState
          icon={MapPinIcon}
          title={ADDRESSES_TEXTS.EMPTY_TITLE}
          text={ADDRESSES_TEXTS.EMPTY_TEXT}
        >
          <Button
            onClick={state.openCreate}
            icon={<PlusIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />}
          >
            {ADDRESSES_TEXTS.ADD_ADDRESS}
          </Button>
        </EmptyState>
      ) : null}
      {state.items.length > 0 ? (
        <div className="flex flex-col gap-3">
          <AddressesToolbar sort={state.sort} onSortChange={state.setSort} />
          <AddressesListSection
            items={state.items}
            busyDefaultId={state.busyDefaultId}
            onToggleDefault={(item, next) => void state.toggleDefault(item, next)}
            onEdit={state.openEdit}
            onDelete={state.requestDelete}
          />
        </div>
      ) : null}
      <AddressFormDialog
        dialog={state.dialog}
        isSaving={state.isSaving}
        submitError={state.formError}
        onClose={state.closeFormDialog}
        onSubmit={state.submitForm}
      />
      <DeleteAddressDialog
        target={state.deleteTarget}
        isDeleting={state.isDeleting}
        errorMessage={state.deleteError}
        onCancel={state.cancelDelete}
        onConfirm={state.confirmDelete}
      />
    </div>
  );
}
