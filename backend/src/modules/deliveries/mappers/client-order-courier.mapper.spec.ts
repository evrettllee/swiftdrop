import { ORDER_STATUS, ORDER_STATUS_VALUES } from '@/common/enums/order-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import { VEHICLE_TYPE } from '@/common/enums/vehicle-type.enum';
import type { ClientOrderCourierRow } from '../types/deliveries.types';
import { toClientOrderCourier } from './client-order-courier.mapper';

const PHONE = '+375331112233';
const AVATAR_UPDATED_AT = new Date('2026-12-01T10:00:00.000Z');

const ROW: ClientOrderCourierRow = {
  orderId: 77,
  courierId: 3,
  status: ORDER_STATUS.COURIER_ASSIGNED,
  otpCode: '4821',
  firstName: 'Дмитрий',
  lastName: 'Соколов',
  phone: PHONE,
  courierRole: ROLE.COURIER,
  courierIsBlocked: false,
  courierDeletedAt: null,
  courierAvatarUpdatedAt: AVATAR_UPDATED_AT,
  vehicleType: VEHICLE_TYPE.CAR,
  brand: 'Skoda',
  model: 'Octavia',
  licensePlate: '1234 AB-7',
};

const PHONE_BY_STATUS = {
  pending: false,
  awaiting_confirmation: false,
  confirmed: false,
  awaiting_manual_assignment: false,
  courier_assigned: true,
  picked_up: true,
  in_transit: true,
  delivered: false,
  cancelled: false,
  rejected: false,
} as const satisfies Record<(typeof ORDER_STATUS_VALUES)[number], boolean>;

describe('toClientOrderCourier', () => {
  it('should show the courier with a short name, avatarUrl and hide the code before the pickup', () => {
    const view = toClientOrderCourier(ROW);

    expect(view.courier?.name).toBe('Дмитрий С.');
    expect(view.courier?.avatarUrl).toBe(
      `/api/orders/${ROW.orderId}/courier/avatar?v=${AVATAR_UPDATED_AT.getTime()}`,
    );
    expect(view.courier?.vehicle?.licensePlate).toBe(ROW.licensePlate);
    expect(view.deliveryCode).toBeNull();
  });

  it.each(ORDER_STATUS_VALUES.map((status) => [status, PHONE_BY_STATUS[status]] as const))(
    'should expose the vehicle license plate only in active status %s: %s',
    (status, hasPlate) => {
      const courier = toClientOrderCourier({ ...ROW, status }).courier;

      if (courier !== null) {
        expect(courier.vehicle?.licensePlate).toBe(hasPlate ? ROW.licensePlate : null);
      }
    },
  );

  it('should keep avatarUrl null when courier has no avatar or is blocked or deleted', () => {
    expect(
      toClientOrderCourier({ ...ROW, courierAvatarUpdatedAt: null }).courier?.avatarUrl,
    ).toBeNull();
    expect(toClientOrderCourier({ ...ROW, courierIsBlocked: true }).courier?.avatarUrl).toBeNull();
    expect(
      toClientOrderCourier({ ...ROW, courierDeletedAt: AVATAR_UPDATED_AT }).courier?.avatarUrl,
    ).toBeNull();
    expect(
      toClientOrderCourier({ ...ROW, courierRole: ROLE.CLIENT }).courier?.avatarUrl,
    ).toBeNull();
  });

  it('should keep avatarUrl on delivered orders and hide courier on cancelled orders', () => {
    expect(
      toClientOrderCourier({ ...ROW, status: ORDER_STATUS.DELIVERED }).courier?.avatarUrl,
    ).toBe(`/api/orders/${ROW.orderId}/courier/avatar?v=${AVATAR_UPDATED_AT.getTime()}`);
    expect(toClientOrderCourier({ ...ROW, status: ORDER_STATUS.CANCELLED }).courier).toBeNull();
  });

  it.each(ORDER_STATUS_VALUES.map((status) => [status, PHONE_BY_STATUS[status]] as const))(
    'should give the phone in %s: %s',
    (status, hasPhone) => {
      const courier = toClientOrderCourier({ ...ROW, status }).courier;

      expect(courier !== null && 'phone' in courier).toBe(hasPhone);
      expect(courier?.phone).toBe(hasPhone ? PHONE : undefined);
    },
  );

  it('should leave the phone key out when the courier has no phone', () => {
    const view = toClientOrderCourier({ ...ROW, phone: null });

    expect(Object.keys(view.courier ?? {})).toEqual([
      'name',
      'avatarUrl',
      'vehicle',
      'ratingAverage',
      'ratingCount',
    ]);
  });

  it('should show the code once the parcel is picked up', () => {
    expect(toClientOrderCourier({ ...ROW, status: ORDER_STATUS.PICKED_UP }).deliveryCode).toBe(
      ROW.otpCode,
    );
  });
});
