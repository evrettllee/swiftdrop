import { ROLE } from '@/common/enums/role.enum';
import { VEHICLE_TYPE } from '@/common/enums/vehicle-type.enum';
import type { AnalyticsCourierQueryRow } from '../types/manager-analytics.types';
import { toAnalyticsCourier } from './analytics-courier.mapper';

const UPDATED_AT = new Date('2026-10-20T10:00:00.000Z');

function baseRow(overrides: Partial<AnalyticsCourierQueryRow> = {}): AnalyticsCourierQueryRow {
  return {
    courierId: 42,
    name: 'Дмитрий Соколов',
    vehicleType: VEHICLE_TYPE.CAR,
    delivered: 12,
    onTimePct: 91.5,
    avgDeliveryMin: 28,
    declinedOffers: 1,
    hoursOnline: 6.5,
    ratingAverage: 4.8,
    ratingCount: 14,
    isBlocked: false,
    deletedAt: null,
    roleName: ROLE.COURIER,
    avatarUpdatedAt: UPDATED_AT,
    ...overrides,
  };
}

describe('toAnalyticsCourier', () => {
  it('should build manager courier avatar URL for eligible active courier', () => {
    const mapped = toAnalyticsCourier(baseRow());

    expect(mapped.avatarUrl).toBe(`/api/manager/couriers/42/avatar?v=${UPDATED_AT.getTime()}`);
    expect(mapped.ratingAverage).toBe(4.8);
    expect(mapped.ratingCount).toBe(14);
  });

  it('should omit avatar URL for blocked, deleted, or non-courier accounts', () => {
    expect(toAnalyticsCourier(baseRow({ isBlocked: true })).avatarUrl).toBeNull();
    expect(toAnalyticsCourier(baseRow({ deletedAt: UPDATED_AT })).avatarUrl).toBeNull();
    expect(toAnalyticsCourier(baseRow({ roleName: ROLE.CLIENT })).avatarUrl).toBeNull();
    expect(toAnalyticsCourier(baseRow({ avatarUpdatedAt: null })).avatarUrl).toBeNull();
  });

  it('should omit internal account flags from mapped analytics response', () => {
    const mapped = toAnalyticsCourier(baseRow());

    expect(mapped).not.toHaveProperty('isBlocked');
    expect(mapped).not.toHaveProperty('deletedAt');
    expect(mapped).not.toHaveProperty('roleName');
    expect(mapped).not.toHaveProperty('avatarUpdatedAt');
  });
});
