import { ADDRESS_FIELD_LENGTH } from '@/common/constants/field-lengths.constants';
import {
  addressIdParamSchema,
  createSavedAddressSchema,
  updateSavedAddressSchema,
} from './saved-address.dto';

const VALID_INPUT = {
  label: '  Дом  ',
  city: '  Минск ',
  street: ' ул. Ленина ',
  house: ' 10а ',
  apartment: ' 42 ',
  latitude: 53.9,
  longitude: 27.56,
  isDefault: true,
};

describe('Saved address DTO schemas', () => {
  it('should normalize valid create inputs and turn empty optional label or apartment into null', () => {
    expect(createSavedAddressSchema.parse(VALID_INPUT)).toEqual({
      label: 'Дом',
      city: 'Минск',
      street: 'ул. Ленина',
      house: '10а',
      apartment: '42',
      latitude: 53.9,
      longitude: 27.56,
      isDefault: true,
    });

    expect(
      createSavedAddressSchema.parse({
        label: '   ',
        city: 'Минск',
        street: 'пр-т Независимости',
        house: '1',
        apartment: '',
        latitude: 53.9,
        longitude: 27.56,
      }),
    ).toMatchObject({ label: null, apartment: null });
  });

  it('should reject invalid text, invalid coordinates, and unsupported fields', () => {
    expect(() => createSavedAddressSchema.parse({ ...VALID_INPUT, city: '   ' })).toThrow();
    expect(() =>
      createSavedAddressSchema.parse({
        ...VALID_INPUT,
        street: 'a'.repeat(ADDRESS_FIELD_LENGTH.STREET + 1),
      }),
    ).toThrow();
    expect(() => createSavedAddressSchema.parse({ ...VALID_INPUT, latitude: 91 })).toThrow();
    expect(() => createSavedAddressSchema.parse({ ...VALID_INPUT, longitude: -181 })).toThrow();
    expect(() =>
      createSavedAddressSchema.parse({ ...VALID_INPUT, latitude: Number.NaN }),
    ).toThrow();
    expect(() => createSavedAddressSchema.parse({ ...VALID_INPUT, entrance: '2' })).toThrow();
    expect(() => createSavedAddressSchema.parse({ ...VALID_INPUT, userId: 99 })).toThrow();
  });

  it('should validate partial updates, explicit clearing, empty payload, and addressId param', () => {
    expect(updateSavedAddressSchema.parse({ label: '', apartment: null })).toEqual({
      label: null,
      apartment: null,
    });
    expect(updateSavedAddressSchema.parse({ isDefault: false })).toEqual({ isDefault: false });
    expect(() => updateSavedAddressSchema.parse({})).toThrow();
    expect(() => updateSavedAddressSchema.parse({ addressId: 1 })).toThrow();

    expect(addressIdParamSchema.parse({ addressId: '15' })).toEqual({ addressId: 15 });
    expect(() => addressIdParamSchema.parse({ addressId: '0' })).toThrow();
    expect(() => addressIdParamSchema.parse({ addressId: 'abc' })).toThrow();
  });
});
