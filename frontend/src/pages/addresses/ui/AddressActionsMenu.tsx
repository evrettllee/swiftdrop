import {
  DotsThreeIcon,
  type Icon,
  PencilSimpleIcon,
  StarIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { useState } from 'react';
import type { SavedAddress } from '@/entities/saved-address';
import { COLOR_TRANSITION_CLASS, ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { POPOVER_ALIGN, POPOVER_KIND, Popover } from '@/shared/ui/popover';
import { ADDRESSES_TEXTS } from '../config/texts';

const MENU_ITEM_BASE = `flex min-h-11 w-full items-center gap-2.5 px-4 text-start text-small outline-none hover:bg-surface-muted focus-visible:bg-surface-muted ${COLOR_TRANSITION_CLASS}`;

type AddressActionsMenuProps = {
  address: SavedAddress;
  cardLabel: string;
  isBusy: boolean;
  onEdit: (address: SavedAddress) => void;
  onMakeDefault: (address: SavedAddress) => void;
  onDelete: (address: SavedAddress) => void;
};

type MenuActionItemProps = {
  icon: Icon;
  label: string;
  tone?: 'default' | 'danger';
  onClick: () => void;
};

function MenuActionItem({ icon: ItemIcon, label, tone = 'default', onClick }: MenuActionItemProps) {
  const textTone = tone === 'danger' ? 'text-danger' : 'text-fg';
  const iconTone = tone === 'danger' ? 'text-danger' : 'text-fg-secondary';

  return (
    <button
      type="button"
      role="menuitem"
      className={`${MENU_ITEM_BASE} ${textTone}`}
      onClick={onClick}
    >
      <ItemIcon
        size={ICON_SIZE.SMALL}
        weight={ICON_WEIGHT}
        aria-hidden="true"
        className={`shrink-0 ${iconTone}`}
      />
      <span>{label}</span>
    </button>
  );
}

export function AddressActionsMenu({
  address,
  cardLabel,
  isBusy,
  onEdit,
  onMakeDefault,
  onDelete,
}: AddressActionsMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const menuLabel = ADDRESSES_TEXTS.menuLabel(cardLabel);

  function choose(action: () => void): void {
    setIsOpen(false);
    action();
  }

  return (
    <Popover
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      label={menuLabel}
      align={POPOVER_ALIGN.END}
      kind={POPOVER_KIND.MENU}
      panelClassName="w-52 py-1"
      trigger={(props) => (
        <button
          type="button"
          aria-label={menuLabel}
          disabled={isBusy}
          aria-busy={isBusy || undefined}
          {...props}
          className={joinClassNames(
            'grid size-11 shrink-0 place-items-center rounded-md text-fg-secondary hover:bg-selected hover:text-fg',
            'disabled:cursor-not-allowed disabled:opacity-60',
            COLOR_TRANSITION_CLASS,
          )}
        >
          <DotsThreeIcon size={ICON_SIZE.MEDIUM} weight="bold" aria-hidden="true" />
        </button>
      )}
    >
      <MenuActionItem
        icon={PencilSimpleIcon}
        label={ADDRESSES_TEXTS.EDIT_ACTION}
        onClick={() => choose(() => onEdit(address))}
      />
      {address.isDefault ? null : (
        <MenuActionItem
          icon={StarIcon}
          label={ADDRESSES_TEXTS.MAKE_DEFAULT_ACTION}
          onClick={() => choose(() => onMakeDefault(address))}
        />
      )}
      <MenuActionItem
        icon={TrashIcon}
        label={ADDRESSES_TEXTS.DELETE_ACTION}
        tone="danger"
        onClick={() => choose(() => onDelete(address))}
      />
    </Popover>
  );
}
