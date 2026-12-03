import { PencilSimpleIcon, StarIcon, TrashIcon } from '@phosphor-icons/react';
import { formatSavedAddressLine, type SavedAddress } from '@/entities/saved-address';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { Button } from '@/shared/ui/button';
import { IconButton } from '@/shared/ui/icon-button';
import { Tooltip } from '@/shared/ui/tooltip';
import { ADDRESSES_TEXTS } from '../config/texts';

type AddressCardProps = {
  address: SavedAddress;
  isDefaultBusy: boolean;
  onToggleDefault: (address: SavedAddress, nextDefault: boolean) => void;
  onEdit: (address: SavedAddress) => void;
  onDelete: (address: SavedAddress) => void;
};

export function AddressCard({
  address,
  isDefaultBusy,
  onToggleDefault,
  onEdit,
  onDelete,
}: AddressCardProps) {
  const formattedLine = formatSavedAddressLine(address);
  const cardLabel = address.label ?? formattedLine;
  const defaultLabel = address.isDefault
    ? ADDRESSES_TEXTS.REMOVE_DEFAULT_ACTION
    : ADDRESSES_TEXTS.MAKE_DEFAULT_ACTION;

  return (
    <article
      aria-label={cardLabel}
      className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between lg:p-5"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-heading-sm font-semibold text-balance">{cardLabel}</h2>
          {address.isDefault ? (
            <span className="inline-flex items-center rounded-sm border border-accent bg-selected px-2 py-0.5 text-caption font-semibold text-accent">
              {ADDRESSES_TEXTS.DEFAULT_BADGE}
            </span>
          ) : null}
        </div>
        {address.label === null ? null : (
          <p className="text-small text-pretty text-fg-secondary">{formattedLine}</p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Tooltip content={defaultLabel}>
          <IconButton
            aria-label={defaultLabel}
            aria-pressed={address.isDefault}
            aria-busy={isDefaultBusy}
            disabled={isDefaultBusy}
            onClick={() => onToggleDefault(address, !address.isDefault)}
            className={joinClassNames(
              'disabled:cursor-not-allowed disabled:opacity-60',
              address.isDefault
                ? 'bg-selected text-accent hover:bg-selected'
                : 'text-fg-secondary hover:bg-selected hover:text-accent',
            )}
          >
            <StarIcon
              size={ICON_SIZE.MEDIUM}
              weight={address.isDefault ? 'fill' : ICON_WEIGHT}
              aria-hidden="true"
            />
          </IconButton>
        </Tooltip>
        <Button
          variant="secondary"
          onClick={() => onEdit(address)}
          icon={<PencilSimpleIcon size={ICON_SIZE.SMALL} weight={ICON_WEIGHT} aria-hidden="true" />}
        >
          {ADDRESSES_TEXTS.EDIT_ACTION}
        </Button>
        <Button
          variant="text"
          onClick={() => onDelete(address)}
          icon={
            <TrashIcon
              size={ICON_SIZE.SMALL}
              weight={ICON_WEIGHT}
              aria-hidden="true"
              className="text-danger"
            />
          }
        >
          <span className="text-danger">{ADDRESSES_TEXTS.DELETE_ACTION}</span>
        </Button>
      </div>
    </article>
  );
}
