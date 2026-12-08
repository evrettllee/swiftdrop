import { toSavedAddress } from './addresses.mapper';

describe('toSavedAddress', () => {
  it('should map explicit saved address fields with ISO timestamps and omit userId', () => {
    const createdAt = new Date('2026-11-29T10:00:00.000Z');
    const updatedAt = new Date('2026-11-29T10:05:00.000Z');

    const result = toSavedAddress({
      addressId: 12,
      userId: 7,
      label: 'Офис',
      city: 'Минск',
      street: 'ул. Немига',
      house: '5',
      apartment: null,
      latitude: 53.9045,
      longitude: 27.5515,
      isDefault: true,
      createdAt,
      updatedAt,
    });

    expect(result).toEqual({
      addressId: 12,
      label: 'Офис',
      city: 'Минск',
      street: 'ул. Немига',
      house: '5',
      apartment: null,
      latitude: 53.9045,
      longitude: 27.5515,
      isDefault: true,
      createdAt: '2026-11-29T10:00:00.000Z',
      updatedAt: '2026-11-29T10:05:00.000Z',
    });
    expect(result).not.toHaveProperty('userId');
  });
});
