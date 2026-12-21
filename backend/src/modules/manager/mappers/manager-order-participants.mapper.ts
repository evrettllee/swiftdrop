import { type CourierRatingSummary, EMPTY_COURIER_RATING } from '@/common/database/courier-ratings';
import { ROLE } from '@/common/enums/role.enum';
import { fullPersonName } from '@/common/utils/person-name';
import {
  buildManagerCourierAvatarUrl,
  buildManagerOrderClientAvatarUrl,
  eligibleAvatarUpdatedAt,
} from '@/modules/users/utils/avatar-url';
import type { ManagerOrderDetails } from '../dto/manager-order-details.dto';
import type { OrderDetailsRow } from '../utils/manager-order-row-query';

export function toOrderClient(order: OrderDetailsRow): ManagerOrderDetails['client'] {
  const { client } = order;
  const avatarUpdatedAt = eligibleAvatarUpdatedAt(
    client.avatarUpdatedAt,
    client.isBlocked,
    client.deletedAt,
    client.role === ROLE.CLIENT,
  );
  return {
    id: client.id,
    name: fullPersonName(client.firstName, client.lastName),
    avatarUrl: buildManagerOrderClientAvatarUrl(order.orderId, avatarUpdatedAt),
    phone: client.phone,
    email: client.email,
  };
}

export function toOrderCourier(
  order: OrderDetailsRow,
  courierRating: CourierRatingSummary = EMPTY_COURIER_RATING,
): ManagerOrderDetails['courier'] {
  const { courierId, courier, vehicle } = order;
  if (
    courierId === null ||
    courier === null ||
    courier.firstName === null ||
    courier.lastName === null
  ) {
    return null;
  }
  const avatarUpdatedAt = eligibleAvatarUpdatedAt(
    courier.avatarUpdatedAt,
    courier.isBlocked,
    courier.deletedAt,
    courier.role === ROLE.COURIER,
  );
  return {
    id: courierId,
    name: fullPersonName(courier.firstName, courier.lastName),
    avatarUrl: buildManagerCourierAvatarUrl(courierId, avatarUpdatedAt),
    phone: courier.phone,
    vehicle,
    ratingAverage: courierRating.ratingAverage,
    ratingCount: courierRating.ratingCount,
  };
}
