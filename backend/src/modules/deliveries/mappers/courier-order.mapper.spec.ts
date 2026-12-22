import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import type { CourierOrderRow } from '../types/deliveries.types';
import { toCourierOrder } from './courier-order.mapper';

const UPDATED_AT = new Date('2026-12-01T10:00:00.000Z');
const POINT = {
  city: 'Минск',
  street: 'ул. Ленина',
  house: '1',
  apartment: null,
  latitude: 53.9,
  longitude: 27.56,
};

const ROW: CourierOrderRow = {
  orderId: 55,
  status: ORDER_STATUS.COURIER_ASSIGNED,
  pickup: POINT,
  delivery: POINT,
  sender: {
    firstName: 'Иван',
    lastName: 'Петров',
    phone: '+375291234567',
    role: ROLE.CLIENT,
    isBlocked: false,
    deletedAt: null,
    avatarUpdatedAt: UPDATED_AT,
  },
  recipient: { name: 'Анна Козлова', phone: '+375291112233' },
  parcel: { weightKg: 1, lengthCm: 10, widthCm: 10, heightCm: 10, isFragile: false },
  distanceKm: 3.2,
};

describe('toCourierOrder', () => {
  it('should include versioned sender avatarUrl and phones for active assignments', () => {
    const order = toCourierOrder(ROW);

    expect(order.sender).toEqual({
      name: 'Иван Петров',
      phone: '+375291234567',
      avatarUrl: `/api/couriers/me/orders/55/sender/avatar?v=${UPDATED_AT.getTime()}`,
    });
    expect(order.recipient).toEqual({
      name: 'Анна Козлова',
      phone: '+375291112233',
    });
  });

  it('should omit sender avatarUrl and clear sender and recipient phones for inactive statuses', () => {
    for (const status of [ORDER_STATUS.DELIVERED, ORDER_STATUS.CANCELLED, ORDER_STATUS.CONFIRMED]) {
      const order = toCourierOrder({ ...ROW, status });
      expect(order.sender.avatarUrl).toBeNull();
      expect(order.sender.phone).toBeNull();
      expect(order.recipient.phone).toBeNull();
    }
  });

  it('should return null sender avatarUrl when missing, blocked, deleted or non-client', () => {
    expect(
      toCourierOrder({ ...ROW, sender: { ...ROW.sender, avatarUpdatedAt: null } }).sender.avatarUrl,
    ).toBeNull();
    expect(
      toCourierOrder({ ...ROW, sender: { ...ROW.sender, isBlocked: true } }).sender.avatarUrl,
    ).toBeNull();
    expect(
      toCourierOrder({ ...ROW, sender: { ...ROW.sender, deletedAt: UPDATED_AT } }).sender.avatarUrl,
    ).toBeNull();
    expect(
      toCourierOrder({ ...ROW, sender: { ...ROW.sender, role: ROLE.COURIER } }).sender.avatarUrl,
    ).toBeNull();
  });
});
