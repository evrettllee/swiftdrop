import { PencilSimpleIcon, StarIcon, TrashIcon } from '@phosphor-icons/react';
import type { SavedAddress } from '@/entities/saved-address';
import { ACTION_MENU_TONE, ActionMenu, type ActionMenuGroup } from '@/shared/ui/action-menu';
import { ADDRESSES_TEXTS } from '../config/texts';

type AddressActionsMenuProps = {
  address: SavedAddress;
  cardLabel: string;
  isBusy: boolean;
  onEdit: (address: SavedAddress) => void;
  onMakeDefault: (address: SavedAddress) => void;
  onDelete: (address: SavedAddress) => void;
};

export function AddressActionsMenu({
  address,
  cardLabel,
  isBusy,
  onEdit,
  onMakeDefault,
  onDelete,
}: AddressActionsMenuProps) {
  const menuLabel = ADDRESSES_TEXTS.menuLabel(cardLabel);
  const primaryGroup: ActionMenuGroup = [
    {
      id: 'edit',
      label: ADDRESSES_TEXTS.EDIT_ACTION,
      icon: PencilSimpleIcon,
      onSelect: () => onEdit(address),
    },
    ...(address.isDefault
      ? []
      : [
          {
            id: 'make-default',
            label: ADDRESSES_TEXTS.MAKE_DEFAULT_ACTION,
            icon: StarIcon,
            onSelect: () => onMakeDefault(address),
          },
        ]),
  ];
  const destructiveGroup: ActionMenuGroup = [
    {
      id: 'delete',
      label: ADDRESSES_TEXTS.DELETE_ACTION,
      icon: TrashIcon,
      tone: ACTION_MENU_TONE.DANGER,
      onSelect: () => onDelete(address),
    },
  ];

  return <ActionMenu label={menuLabel} isBusy={isBusy} groups={[primaryGroup, destructiveGroup]} />;
}
