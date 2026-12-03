import { z } from 'zod';
import {
  GEO_COORDINATE_BOUNDS,
  SAVED_ADDRESS_FIELD_LENGTH,
  SAVED_ADDRESS_VALIDATION_MESSAGES,
} from '../config/saved-address';

function buildRequiredTextSchema(
  maxLength: number,
  requiredMessage: string,
  tooLongMessage: string,
) {
  return z
    .string()
    .trim()
    .min(SAVED_ADDRESS_FIELD_LENGTH.TEXT_MIN, requiredMessage)
    .max(maxLength, tooLongMessage);
}

function buildClearableTextSchema(maxLength: number, tooLongMessage: string) {
  return z
    .union([
      z
        .string()
        .trim()
        .max(maxLength, tooLongMessage)
        .transform((value) => (value.length > 0 ? value : null)),
      z.null(),
    ])
    .optional();
}

const latitudeSchema = z
  .number({ error: SAVED_ADDRESS_VALIDATION_MESSAGES.LATITUDE_INVALID })
  .finite(SAVED_ADDRESS_VALIDATION_MESSAGES.LATITUDE_INVALID)
  .min(GEO_COORDINATE_BOUNDS.LATITUDE_MIN, SAVED_ADDRESS_VALIDATION_MESSAGES.LATITUDE_INVALID)
  .max(GEO_COORDINATE_BOUNDS.LATITUDE_MAX, SAVED_ADDRESS_VALIDATION_MESSAGES.LATITUDE_INVALID);

const longitudeSchema = z
  .number({ error: SAVED_ADDRESS_VALIDATION_MESSAGES.LONGITUDE_INVALID })
  .finite(SAVED_ADDRESS_VALIDATION_MESSAGES.LONGITUDE_INVALID)
  .min(GEO_COORDINATE_BOUNDS.LONGITUDE_MIN, SAVED_ADDRESS_VALIDATION_MESSAGES.LONGITUDE_INVALID)
  .max(GEO_COORDINATE_BOUNDS.LONGITUDE_MAX, SAVED_ADDRESS_VALIDATION_MESSAGES.LONGITUDE_INVALID);

const requiredAddressShape = {
  city: buildRequiredTextSchema(
    SAVED_ADDRESS_FIELD_LENGTH.CITY,
    SAVED_ADDRESS_VALIDATION_MESSAGES.CITY_REQUIRED,
    SAVED_ADDRESS_VALIDATION_MESSAGES.CITY_TOO_LONG,
  ),
  street: buildRequiredTextSchema(
    SAVED_ADDRESS_FIELD_LENGTH.STREET,
    SAVED_ADDRESS_VALIDATION_MESSAGES.STREET_REQUIRED,
    SAVED_ADDRESS_VALIDATION_MESSAGES.STREET_TOO_LONG,
  ),
  house: buildRequiredTextSchema(
    SAVED_ADDRESS_FIELD_LENGTH.HOUSE,
    SAVED_ADDRESS_VALIDATION_MESSAGES.HOUSE_REQUIRED,
    SAVED_ADDRESS_VALIDATION_MESSAGES.HOUSE_TOO_LONG,
  ),
  latitude: latitudeSchema,
  longitude: longitudeSchema,
};

export const savedAddressSchema = z.object({
  addressId: z.number().int().positive(),
  label: z.string().nullable(),
  city: z.string(),
  street: z.string(),
  house: z.string(),
  apartment: z.string().nullable(),
  latitude: z.number().finite(),
  longitude: z.number().finite(),
  isDefault: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const savedAddressListSchema = z.array(savedAddressSchema);

export type SavedAddress = z.infer<typeof savedAddressSchema>;

export const createSavedAddressSchema = z.strictObject({
  label: buildClearableTextSchema(
    SAVED_ADDRESS_FIELD_LENGTH.LABEL,
    SAVED_ADDRESS_VALIDATION_MESSAGES.LABEL_TOO_LONG,
  ),
  ...requiredAddressShape,
  apartment: buildClearableTextSchema(
    SAVED_ADDRESS_FIELD_LENGTH.APARTMENT,
    SAVED_ADDRESS_VALIDATION_MESSAGES.APARTMENT_TOO_LONG,
  ),
  isDefault: z.boolean().optional(),
});

export type CreateSavedAddressInput = z.input<typeof createSavedAddressSchema>;

export const updateSavedAddressSchema = z
  .strictObject({
    label: buildClearableTextSchema(
      SAVED_ADDRESS_FIELD_LENGTH.LABEL,
      SAVED_ADDRESS_VALIDATION_MESSAGES.LABEL_TOO_LONG,
    ),
    city: requiredAddressShape.city.optional(),
    street: requiredAddressShape.street.optional(),
    house: requiredAddressShape.house.optional(),
    apartment: buildClearableTextSchema(
      SAVED_ADDRESS_FIELD_LENGTH.APARTMENT,
      SAVED_ADDRESS_VALIDATION_MESSAGES.APARTMENT_TOO_LONG,
    ),
    latitude: latitudeSchema.optional(),
    longitude: longitudeSchema.optional(),
    isDefault: z.boolean().optional(),
  })
  .refine(
    (value) => Object.values(value).some((field) => field !== undefined),
    SAVED_ADDRESS_VALIDATION_MESSAGES.NOTHING_TO_UPDATE,
  );

export type UpdateSavedAddressInput = z.input<typeof updateSavedAddressSchema>;
