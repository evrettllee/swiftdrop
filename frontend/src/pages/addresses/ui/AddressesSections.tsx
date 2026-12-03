import { PlusIcon } from '@phosphor-icons/react';
import type { SavedAddress } from '@/entities/saved-address';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { PageTitle } from '@/shared/ui/page-title';
import { Skeleton } from '@/shared/ui/skeleton';
import { ADDRESSES_TEXTS } from '../config/texts';
import { AddressCard } from './AddressCard';

const SKELETON_ROWS = 3;

export function AddressesSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <div
          key={index}
          className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-5"
        >
          <Skeleton className="h-5 w-40 rounded-sm" />
          <Skeleton className="h-4 w-64 rounded-sm" />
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
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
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
    <div className="flex flex-col gap-4">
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
