import { COURIER_ACTIVE_ORDER_STATUSES } from '@/common/constants/orders.constants';
import type { OrderStatus } from '@/common/enums/order-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import { fullPersonName } from '@/common/utils/person-name';
import {
  buildCourierOrderSenderAvatarUrl,
  eligibleAvatarUpdatedAt,
} from '@/modules/users/utils/avatar-url';
import type { CourierOrder, CourierOrderRow } from '../types/deliveries.types';

const activeOrderStatuses = new Set<OrderStatus>(COURIER_ACTIVE_ORDER_STATUSES);

export function toCourierOrder({ sender, ...row }: CourierOrderRow): CourierOrder {
  const avatarUpdatedAt = activeOrderStatuses.has(row.status)
    ? eligibleAvatarUpdatedAt(
        sender.avatarUpdatedAt,
        sender.isBlocked,
        sender.deletedAt,
        sender.role === ROLE.CLIENT,
      )
    : null;

  return {
    ...row,
    sender: {
      name: fullPersonName(sender.firstName, sender.lastName),
      phone: sender.phone,
      avatarUrl: buildCourierOrderSenderAvatarUrl(row.orderId, avatarUpdatedAt),
    },
  };
}
