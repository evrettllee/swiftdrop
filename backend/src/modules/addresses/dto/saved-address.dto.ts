import { z } from 'zod';
import { DB_INTEGER_MAX } from '@/common/constants/database.constants';
import { ADDRESS_FIELD_LENGTH } from '@/common/constants/field-lengths.constants';
import {
  ADDRESS_VALIDATION_MESSAGES,
  buildClearableAddressTextSchema,
  coreAddressShape,
} from '@/common/schemas/address-fields.schema';
import { ADDRESSES_MESSAGES } from '../constants/addresses.constants';

const clearableLabelSchema = buildClearableAddressTextSchema(
  ADDRESS_FIELD_LENGTH.LABEL,
  ADDRESS_VALIDATION_MESSAGES.LABEL_TOO_LONG,
);

const clearableApartmentSchema = buildClearableAddressTextSchema(
  ADDRESS_FIELD_LENGTH.APARTMENT,
  ADDRESS_VALIDATION_MESSAGES.APARTMENT_TOO_LONG,
);

const optionalDefaultSchema = z
  .boolean({ error: ADDRESSES_MESSAGES.IS_DEFAULT_INVALID })
  .optional();

export const addressIdParamSchema = z.object({
  addressId: z.coerce
    .number({ error: ADDRESSES_MESSAGES.ADDRESS_ID_INVALID })
    .int(ADDRESSES_MESSAGES.ADDRESS_ID_INVALID)
    .positive(ADDRESSES_MESSAGES.ADDRESS_ID_INVALID)
    .max(DB_INTEGER_MAX, ADDRESSES_MESSAGES.ADDRESS_ID_INVALID),
});

export const createSavedAddressSchema = z.strictObject({
  label: clearableLabelSchema,
  ...coreAddressShape,
  apartment: clearableApartmentSchema,
  isDefault: optionalDefaultSchema,
});

export const updateSavedAddressSchema = z
  .strictObject({
    label: clearableLabelSchema,
    city: coreAddressShape.city.optional(),
    street: coreAddressShape.street.optional(),
    house: coreAddressShape.house.optional(),
    apartment: clearableApartmentSchema,
    latitude: coreAddressShape.latitude.optional(),
    longitude: coreAddressShape.longitude.optional(),
    isDefault: optionalDefaultSchema,
  })
  .refine(
    (value) => Object.values(value).some((field) => field !== undefined),
    ADDRESSES_MESSAGES.NOTHING_TO_UPDATE,
  );

export const savedAddressStateSchema = z.strictObject({
  label: z.string().trim().max(ADDRESS_FIELD_LENGTH.LABEL).nullable(),
  ...coreAddressShape,
  apartment: z.string().trim().max(ADDRESS_FIELD_LENGTH.APARTMENT).nullable(),
  isDefault: z.boolean(),
});

export type AddressIdParamDto = z.infer<typeof addressIdParamSchema>;
export type CreateSavedAddressDto = z.infer<typeof createSavedAddressSchema>;
export type UpdateSavedAddressDto = z.infer<typeof updateSavedAddressSchema>;
