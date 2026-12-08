import type { KeyboardEvent } from 'react';
import { CheckIcon } from '@phosphor-icons/react';
import {
  formatSavedAddressLine,
  type SavedAddress,
  SAVED_ADDRESSES_STATUS,
  useSavedAddresses,
} from '@/entities/saved-address';
import type { AddressParts } from '@/shared/api';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import type { GeoPoint } from '@/shared/lib/geo';
import { Button } from '@/shared/ui/button';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { Skeleton } from '@/shared/ui/skeleton';
import { CHECKOUT_SAVED_ADDRESS_TEXTS } from '../config/texts';
import { isSavedAddressSelectedForPoint } from '../model/saved-address-picker';

const NAV_KEYS = {
  NEXT: 'ArrowDown',
  PREV: 'ArrowUp',
  FIRST: 'Home',
  LAST: 'End',
} as const;

function handleListKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
  const buttons = Array.from(
    event.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-address-option]'),
  );
  if (buttons.length === 0) {
    return;
  }

  const current = buttons.findIndex((button) => button === document.activeElement);
  let targetIndex = -1;

  if (event.key === NAV_KEYS.NEXT) {
    targetIndex = current === -1 ? 0 : (current + 1) % buttons.length;
  } else if (event.key === NAV_KEYS.PREV) {
    targetIndex =
      current === -1 ? buttons.length - 1 : (current - 1 + buttons.length) % buttons.length;
  } else if (event.key === NAV_KEYS.FIRST) {
    targetIndex = 0;
  } else if (event.key === NAV_KEYS.LAST) {
    targetIndex = buttons.length - 1;
  }

  if (targetIndex !== -1) {
    event.preventDefault();
    buttons[targetIndex].focus();
  }
}

function PickerOptionRow({
  address,
  isSelected,
  onPick,
}: {
  address: SavedAddress;
  isSelected: boolean;
  onPick: (address: SavedAddress) => void;
}) {
  const line = formatSavedAddressLine(address);
  const headline = address.label ?? line;

  return (
    <button
      type="button"
      data-address-option="true"
      aria-pressed={isSelected}
      onClick={() => onPick(address)}
      className={`flex w-full cursor-pointer flex-col gap-1 py-3 pe-4 text-start transition-colors hover:bg-selected ${
        isSelected ? 'border-s-2 border-s-accent bg-selected ps-3.5' : 'ps-4'
      }`}
    >
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5">
          {isSelected ? (
            <CheckIcon
              size={ICON_SIZE.SMALL}
              weight={ICON_WEIGHT}
              aria-hidden="true"
              className="shrink-0 text-accent"
            />
          ) : null}
          <span className={`text-body font-semibold ${isSelected ? 'text-accent' : 'text-fg'}`}>
            {headline}
          </span>
        </span>
        {address.isDefault ? (
          <span className="rounded-sm border border-accent px-2 py-0.5 text-caption font-semibold text-accent">
            {CHECKOUT_SAVED_ADDRESS_TEXTS.DEFAULT_BADGE}
          </span>
        ) : null}
      </span>
      {address.label === null ? null : <span className="text-small text-fg-secondary">{line}</span>}
    </button>
  );
}

export function SavedAddressPickerList({
  selectedPoint,
  selectedParts,
  apartmentValue,
  onPick,
}: {
  selectedPoint: GeoPoint | null;
  selectedParts: AddressParts | null;
  apartmentValue: string;
  onPick: (address: SavedAddress) => void;
}) {
  const { items, status, errorMessage, reload } = useSavedAddresses();

  if (status === SAVED_ADDRESSES_STATUS.LOADING && items.length === 0) {
    return (
      <div className="flex flex-col gap-2 p-3" aria-busy="true">
        <Skeleton className="h-12 w-full rounded-sm" />
        <Skeleton className="h-12 w-full rounded-sm" />
      </div>
    );
  }

  if (status === SAVED_ADDRESSES_STATUS.ERROR && items.length === 0) {
    return (
      <div className="p-3">
        <InlineAlert variant="error">
          <div className="flex flex-col gap-2">
            <span>{errorMessage}</span>
            <div>
              <Button variant="secondary" onClick={() => void reload()}>
                {CHECKOUT_SAVED_ADDRESS_TEXTS.RETRY}
              </Button>
            </div>
          </div>
        </InlineAlert>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <p className="px-4 py-4 text-small text-fg-secondary">{CHECKOUT_SAVED_ADDRESS_TEXTS.EMPTY}</p>
    );
  }

  return (
    <div onKeyDown={handleListKeyDown} className="flex flex-col divide-y divide-border">
      {items.map((address) => (
        <PickerOptionRow
          key={address.addressId}
          address={address}
          isSelected={isSavedAddressSelectedForPoint(
            address,
            selectedPoint,
            selectedParts,
            apartmentValue,
          )}
          onPick={onPick}
        />
      ))}
    </div>
  );
}
