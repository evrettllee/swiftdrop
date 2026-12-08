import { formatSavedAddressLine, type SavedAddress } from '@/entities/saved-address';
import { formatShortDate } from '@/shared/lib/format';
import { ADDRESSES_TEXTS } from '../config/texts';
import { resolveAddressDisplayName } from '../model/address-sort';
import { AddressActionsMenu } from './AddressActionsMenu';
import { AddressTypeIcon } from './AddressTypeIcon';

type AddressCardProps = {
  address: SavedAddress;
  isDefaultBusy: boolean;
  onToggleDefault: (address: SavedAddress, nextDefault: boolean) => void;
  onEdit: (address: SavedAddress) => void;
  onDelete: (address: SavedAddress) => void;
};

function formatUpdatedLabel(updatedAt: string): string | null {
  const parsed = new Date(updatedAt);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return ADDRESSES_TEXTS.updatedAt(formatShortDate(parsed));
}

export function AddressCard({
  address,
  isDefaultBusy,
  onToggleDefault,
  onEdit,
  onDelete,
}: AddressCardProps) {
  const formattedLine = formatSavedAddressLine(address);
  const cardLabel = resolveAddressDisplayName(address);
  const hasCustomTitle = address.label !== null && address.label.trim().length > 0;
  const updatedLabel = formatUpdatedLabel(address.updatedAt);

  return (
    <article
      aria-label={cardLabel}
      className="flex items-start justify-between gap-3 rounded-lg bg-surface px-4 py-3 shadow-md lg:items-center lg:gap-4 dark:border dark:border-border"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <AddressTypeIcon label={address.label} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <h2 className="min-w-0 text-body font-semibold text-pretty [overflow-wrap:anywhere] text-fg">
              {cardLabel}
            </h2>
            {address.isDefault ? (
              <span className="inline-flex shrink-0 items-center rounded-sm bg-selected px-2 py-0.5 text-caption font-semibold text-accent">
                {ADDRESSES_TEXTS.DEFAULT_BADGE}
              </span>
            ) : null}
          </div>
          {hasCustomTitle ? (
            <p className="text-small text-pretty [overflow-wrap:anywhere] text-fg-secondary">
              {formattedLine}
            </p>
          ) : null}
          {updatedLabel === null ? null : (
            <p className="text-caption text-fg-secondary tabular-nums">{updatedLabel}</p>
          )}
        </div>
      </div>
      <div className="-me-2 -mt-1 shrink-0 lg:my-0">
        <AddressActionsMenu
          address={address}
          cardLabel={cardLabel}
          isBusy={isDefaultBusy}
          onEdit={onEdit}
          onMakeDefault={(target) => onToggleDefault(target, true)}
          onDelete={onDelete}
        />
      </div>
    </article>
  );
}
