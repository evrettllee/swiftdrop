import { type CourierRatingSummary, EMPTY_COURIER_RATING } from '@/common/database/courier-ratings';
import type { OrderStatus } from '@/common/enums/order-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import { shortPersonName } from '@/common/utils/person-name';
import { toCourierVehicle } from '@/modules/couriers/mappers/courier-profile.mapper';
import {
  buildClientOrderCourierAvatarUrl,
  eligibleAvatarUpdatedAt,
} from '@/modules/users/utils/avatar-url';
import {
  COURIER_CONTACT_STATUSES,
  COURIER_VISIBLE_STATUSES,
  DELIVERY_CODE_VISIBLE_STATUSES,
} from '../constants/deliveries.constants';
import type { ClientOrderCourier, ClientOrderCourierRow } from '../types/deliveries.types';

const courierVisible = new Set<OrderStatus>(COURIER_VISIBLE_STATUSES);
const contactVisible = new Set<OrderStatus>(COURIER_CONTACT_STATUSES);
const codeVisible = new Set<OrderStatus>(DELIVERY_CODE_VISIBLE_STATUSES);

function contact(row: ClientOrderCourierRow): { phone?: string } {
  return row.phone !== null && contactVisible.has(row.status) ? { phone: row.phone } : {};
}

export function toClientOrderCourier(
  row: ClientOrderCourierRow,
  rating: CourierRatingSummary = EMPTY_COURIER_RATING,
): ClientOrderCourier {
  const { firstName, lastName, vehicleType } = row;
  const showCourier = courierVisible.has(row.status) && firstName !== null && lastName !== null;
  const avatarUpdatedAt = showCourier
    ? eligibleAvatarUpdatedAt(
        row.courierAvatarUpdatedAt,
        row.courierIsBlocked,
        row.courierDeletedAt,
        row.courierRole === ROLE.COURIER,
      )
    : null;

  return {
    courier: showCourier
      ? {
          name: shortPersonName(firstName, lastName),
          avatarUrl: buildClientOrderCourierAvatarUrl(row.orderId, avatarUpdatedAt),
          vehicle: vehicleType
            ? toCourierVehicle({
                type: vehicleType,
                brand: row.brand,
                model: row.model,
                licensePlate: contactVisible.has(row.status) ? row.licensePlate : null,
              })
            : null,
          ratingAverage: rating.ratingAverage,
          ratingCount: rating.ratingCount,
          ...contact(row),
        }
      : null,
    deliveryCode: codeVisible.has(row.status) ? row.otpCode : null,
  };
}
