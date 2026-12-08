import { APARTMENT_MAX_LENGTH } from '@/shared/config';

export const SAVED_ADDRESSES_API_PATHS = {
  ROOT: '/addresses',
  byId: (addressId: number): string => `/addresses/${addressId}`,
} as const;

export const SAVED_ADDRESSES_MAX_COUNT = 20;

export const SAVED_ADDRESS_FIELD_LENGTH = {
  LABEL: 100,
  CITY: 100,
  STREET: 150,
  HOUSE: 20,
  APARTMENT: APARTMENT_MAX_LENGTH,
  TEXT_MIN: 1,
} as const;

export const GEO_COORDINATE_BOUNDS = {
  LATITUDE_MIN: -90,
  LATITUDE_MAX: 90,
  LONGITUDE_MIN: -180,
  LONGITUDE_MAX: 180,
} as const;

export const SAVED_ADDRESS_VALIDATION_MESSAGES = {
  LABEL_TOO_LONG: `Название адреса должно содержать не больше ${SAVED_ADDRESS_FIELD_LENGTH.LABEL} символов`,
  CITY_REQUIRED: 'Укажите город',
  CITY_TOO_LONG: `Город должен содержать не больше ${SAVED_ADDRESS_FIELD_LENGTH.CITY} символов`,
  STREET_REQUIRED: 'Укажите улицу',
  STREET_TOO_LONG: `Улица должна содержать не больше ${SAVED_ADDRESS_FIELD_LENGTH.STREET} символов`,
  HOUSE_REQUIRED: 'Укажите номер дома',
  HOUSE_TOO_LONG: `Номер дома должен содержать не больше ${SAVED_ADDRESS_FIELD_LENGTH.HOUSE} символов`,
  APARTMENT_TOO_LONG: `Квартира должна содержать не больше ${SAVED_ADDRESS_FIELD_LENGTH.APARTMENT} символов`,
  LATITUDE_INVALID: 'Некорректная широта',
  LONGITUDE_INVALID: 'Некорректная долгота',
  NOTHING_TO_UPDATE: 'Укажите хотя бы одно поле для обновления',
} as const;

export const SAVED_ADDRESS_FORMAT_TEXTS = {
  CITY_PREFIX: 'г. ',
  PARTS_SEPARATOR: ', ',
  FIELD_SEPARATOR: ' ',
  apartment: (apartment: string): string => `кв. ${apartment}`,
} as const;

export const SAVED_ADDRESS_SUGGESTION_PREFIX = 'saved-address';
