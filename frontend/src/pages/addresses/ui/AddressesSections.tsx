import { ArrowsDownUpIcon, PlusIcon } from '@phosphor-icons/react';
import type { SavedAddress } from '@/entities/saved-address';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { PageTitle } from '@/shared/ui/page-title';
import { Select, SELECT_LABEL } from '@/shared/ui/select';
import { Skeleton } from '@/shared/ui/skeleton';
import { ADDRESS_SORT_LABELS, ADDRESSES_TEXTS } from '../config/texts';
import { ADDRESS_SORTS, type AddressSort } from '../model/address-sort';
import { AddressCard } from './AddressCard';

const SKELETON_ROWS = 3;

const SORT_OPTIONS = ADDRESS_SORTS.map((value) => ({
  value,
  label: ADDRESS_SORT_LABELS[value],
}));

export function AddressesSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <div
          key={index}
          className="flex items-start gap-3 rounded-lg bg-surface px-4 py-3 shadow-md dark:border dark:border-border"
        >
          <Skeleton className="mt-0.5 size-9 shrink-0 rounded-full" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Skeleton className="h-4 w-36 rounded-sm" />
            <Skeleton className="h-3.5 w-64 max-w-full rounded-sm" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AddressesHeader({
  count,
  isReady,
  isEmpty,
  isAtLimit,
  onAdd,
}: {
  count: number;
  isReady: boolean;
  isEmpty: boolean;
  isAtLimit: boolean;
  onAdd: () => void;
}) {
  return (
    <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
      <div className="flex flex-col gap-1">
        <PageTitle>{ADDRESSES_TEXTS.PAGE_TITLE}</PageTitle>
        {isReady ? (
          <p className="text-small text-fg-secondary tabular-nums">
            {ADDRESSES_TEXTS.countSummary(count)}
          </p>
        ) : null}
      </div>
      {isReady && !isEmpty ? (
        <Button
          disabled={isAtLimit}
          onClick={onAdd}
          icon={<PlusIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />}
        >
          {ADDRESSES_TEXTS.ADD_ADDRESS}
        </Button>
      ) : null}
    </header>
  );
}

export function AddressesToolbar({
  sort,
  onSortChange,
}: {
  sort: AddressSort;
  onSortChange: (sort: AddressSort) => void;
}) {
  return (
    <div className="flex items-center justify-end">
      <Select<AddressSort>
        label={ADDRESSES_TEXTS.SORT_LABEL}
        labelMode={SELECT_LABEL.HIDDEN}
        icon={ArrowsDownUpIcon}
        options={SORT_OPTIONS}
        value={sort}
        onChange={onSortChange}
        className="w-full lg:w-auto"
        selectClassName="truncate lg:w-auto lg:field-sizing-content"
      />
    </div>
  );
}

export function AddressesListSection({
  items,
  busyDefaultId,
  onToggleDefault,
  onEdit,
  onDelete,
}: {
  items: readonly SavedAddress[];
  busyDefaultId: number | null;
  onToggleDefault: (address: SavedAddress, nextDefault: boolean) => void;
  onEdit: (address: SavedAddress) => void;
  onDelete: (address: SavedAddress) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      {items.map((address) => (
        <AddressCard
          key={address.addressId}
          address={address}
          isDefaultBusy={busyDefaultId === address.addressId}
          onToggleDefault={onToggleDefault}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}
