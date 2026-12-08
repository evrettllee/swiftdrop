import { managerCouriersSchema } from './manager-couriers.dto';

describe('managerCouriersSchema', () => {
  it('should default to first page of 20 sorted by status ascending', () => {
    expect(managerCouriersSchema.parse({})).toEqual({
      pagination: { mode: 'page', page: 1, limit: 20, until: null },
      sort: { key: 'status', direction: 'asc' },
      filters: { states: null, vehicleTypes: null, search: null },
    });
  });

  it('should accept supported sort fields, pagination, and shared map filters', () => {
    expect(
      managerCouriersSchema.parse({
        sort: 'rating:desc',
        page: '2',
        limit: '50',
        until: '120',
        state: 'free,offer',
        vehicleType: 'car,foot',
        q: 'Сокол',
      }),
    ).toEqual({
      pagination: { mode: 'page', page: 2, limit: 50, until: 120 },
      sort: { key: 'rating', direction: 'desc' },
      filters: {
        states: ['free', 'offer'],
        vehicleTypes: ['car', 'foot'],
        search: { kind: 'text', pattern: '%Сокол%' },
      },
    });
  });

  it('should accept phone and activeOrder sort fields', () => {
    expect(managerCouriersSchema.parse({ sort: 'phone:asc' }).sort).toEqual({
      key: 'phone',
      direction: 'asc',
    });
    expect(managerCouriersSchema.parse({ sort: 'activeOrder:desc' }).sort).toEqual({
      key: 'activeOrder',
      direction: 'desc',
    });
  });

  it('should reject invalid sort fields, cursor mode, invalid limits, and unknown params', () => {
    expect(managerCouriersSchema.safeParse({ sort: 'unknown:asc' }).success).toBe(false);
    expect(managerCouriersSchema.safeParse({ sort: 'name:sideways' }).success).toBe(false);
    expect(managerCouriersSchema.safeParse({ cursor: 'abc' }).success).toBe(false);
    expect(managerCouriersSchema.safeParse({ limit: '101' }).success).toBe(false);
    expect(managerCouriersSchema.safeParse({ unknownFlag: '1' }).success).toBe(false);
  });
});
