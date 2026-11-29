import { z } from 'zod';
import { ADDRESS_FIELD_LENGTH } from '@/common/constants/field-lengths.constants';
import { geoPointSchema } from './geo-point.schema';

export const ADDRESS_TEXT_MIN_LENGTH = 1;

export const ADDRESS_VALIDATION_MESSAGES = {
  CITY_REQUIRED: 'Укажите город',
  CITY_TOO_LONG: `Город должен содержать не больше ${ADDRESS_FIELD_LENGTH.CITY} символов`,
  STREET_REQUIRED: 'Укажите улицу',
  STREET_TOO_LONG: `Улица должна содержать не больше ${ADDRESS_FIELD_LENGTH.STREET} символов`,
  HOUSE_REQUIRED: 'Укажите номер дома',
  HOUSE_TOO_LONG: `Номер дома должен содержать не больше ${ADDRESS_FIELD_LENGTH.HOUSE} символов`,
  APARTMENT_TOO_LONG: `Квартира должна содержать не больше ${ADDRESS_FIELD_LENGTH.APARTMENT} символов`,
  LABEL_TOO_LONG: `Название адреса должно содержать не больше ${ADDRESS_FIELD_LENGTH.LABEL} символов`,
} as const;

export function buildRequiredAddressTextSchema(
  maxLength: number,
  requiredMessage: string,
  tooLongMessage: string,
) {
  return z
    .string()
    .trim()
    .min(ADDRESS_TEXT_MIN_LENGTH, requiredMessage)
    .max(maxLength, tooLongMessage);
}

export function buildClearableAddressTextSchema(maxLength: number, tooLongMessage: string) {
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

export const coreAddressShape = {
  ...geoPointSchema.shape,
  city: buildRequiredAddressTextSchema(
    ADDRESS_FIELD_LENGTH.CITY,
    ADDRESS_VALIDATION_MESSAGES.CITY_REQUIRED,
    ADDRESS_VALIDATION_MESSAGES.CITY_TOO_LONG,
  ),
  street: buildRequiredAddressTextSchema(
    ADDRESS_FIELD_LENGTH.STREET,
    ADDRESS_VALIDATION_MESSAGES.STREET_REQUIRED,
    ADDRESS_VALIDATION_MESSAGES.STREET_TOO_LONG,
  ),
  house: buildRequiredAddressTextSchema(
    ADDRESS_FIELD_LENGTH.HOUSE,
    ADDRESS_VALIDATION_MESSAGES.HOUSE_REQUIRED,
    ADDRESS_VALIDATION_MESSAGES.HOUSE_TOO_LONG,
  ),
};
