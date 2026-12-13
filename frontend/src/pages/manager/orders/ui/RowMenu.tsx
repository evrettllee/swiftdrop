import { ArrowSquareOutIcon, UserPlusIcon, XCircleIcon } from '@phosphor-icons/react';
import { formatOrderNumber } from '@/entities/order';
import { ORDER_ACTION } from '@/features/manager-order-actions';
import { getManagerOrderPath } from '@/shared/routes';
import type { ManagerOrderListItem } from '@/shared/staff-api';
import { ACTION_MENU_TONE, ActionMenu, type ActionMenuGroup } from '@/shared/ui/action-menu';
import { MANAGER_ORDERS_TEXTS } from '../config/texts';
import { canAssignRow, canCancelRow, type RowAction } from '../lib/row-actions';

type RowMenuProps = {
  order: ManagerOrderListItem;
  onAction: RowAction;
};

export function RowMenu({ order, onAction }: RowMenuProps) {
  const label = MANAGER_ORDERS_TEXTS.actions(formatOrderNumber(order.id));
  const primaryGroup: ActionMenuGroup = [
    {
      id: 'open',
      label: MANAGER_ORDERS_TEXTS.OPEN_ORDER,
      icon: ArrowSquareOutIcon,
      to: getManagerOrderPath(order.id),
    },
    ...(canAssignRow(order)
      ? [
          {
            id: 'assign',
            label: MANAGER_ORDERS_TEXTS.ASSIGN_COURIER,
            icon: UserPlusIcon,
            onSelect: () => onAction(order, ORDER_ACTION.ASSIGN),
          },
        ]
      : []),
  ];
  const destructiveGroup: ActionMenuGroup = canCancelRow(order)
    ? [
        {
          id: 'cancel',
          label: MANAGER_ORDERS_TEXTS.CANCEL_ORDER,
          icon: XCircleIcon,
          tone: ACTION_MENU_TONE.DANGER,
          onSelect: () => onAction(order, ORDER_ACTION.CANCEL),
        },
      ]
    : [];

  return <ActionMenu label={label} groups={[primaryGroup, destructiveGroup]} />;
}
