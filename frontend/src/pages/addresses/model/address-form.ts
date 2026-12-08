import {
  type CreateSavedAddressInput,
  formatSavedAddressFieldText,
  type SavedAddress,
  SAVED_ADDRESS_FIELD_LENGTH,
  SAVED_ADDRESS_VALIDATION_MESSAGES,
  type UpdateSavedAddressInput,
} from '@/entities/saved-address';
import type { AddressParts, AddressSuggestion } from '@/shared/api';
import type { GeoPoint } from '@/shared/lib/geo';
import { ADDRESSES_TEXTS } from '../config/texts';

export type AddressFormValues = {
  label: string;
  addressText: string;
  apartment: string;
  isDefault: boolean;
  point: GeoPoint | null;
  parts: AddressParts | null;
};

export type AddressFormErrors = {
  label?: string;
  addressText?: string;
  apartment?: string;
};

function normalizeClearable(value: string): string | null {
  const trimmed = value.trim();

  return trimmed.length > 0 ? trimmed : null;
}

function resolveLocation(values: AddressFormValues) {
  if (
    values.point === null ||
    values.parts?.city == null ||
    values.parts.street == null ||
    values.parts.house == null
  ) {
    return null;
  }

  return {
    city: values.parts.city.trim(),
    street: values.parts.street.trim(),
    house: values.parts.house.trim(),
    latitude: values.point.latitude,
    longitude: values.point.longitude,
  };
}

export function buildInitialAddressForm(address: SavedAddress | null): AddressFormValues {
  if (address === null) {
    return {
      label: '',
      addressText: '',
      apartment: '',
      isDefault: false,
      point: null,
      parts: null,
    };
  }

  return {
    label: address.label ?? '',
    addressText: formatSavedAddressFieldText(address),
    apartment: address.apartment ?? '',
    isDefault: address.isDefault,
    point: { latitude: address.latitude, longitude: address.longitude },
    parts: { city: address.city, street: address.street, house: address.house },
  };
}

export function applySuggestionToAddressForm(
  current: AddressFormValues,
  suggestion: AddressSuggestion,
): AddressFormValues {
  return {
    ...current,
    addressText: suggestion.name,
    point: suggestion.point,
    parts: suggestion.parts,
  };
}

function validateAddressPart(values: AddressFormValues): string | undefined {
  if (values.point === null || values.parts === null) {
    return ADDRESSES_TEXTS.VALIDATION_ADDRESS_REQUIRED;
  }
  const city = values.parts.city?.trim() ?? '';
  const street = values.parts.street?.trim() ?? '';
  const house = values.parts.house?.trim() ?? '';
  if (city === '' || street === '' || house === '') {
    return ADDRESSES_TEXTS.VALIDATION_ADDRESS_INCOMPLETE;
  }
  if (city.length > SAVED_ADDRESS_FIELD_LENGTH.CITY) {
    return SAVED_ADDRESS_VALIDATION_MESSAGES.CITY_TOO_LONG;
  }
  if (street.length > SAVED_ADDRESS_FIELD_LENGTH.STREET) {
    return SAVED_ADDRESS_VALIDATION_MESSAGES.STREET_TOO_LONG;
  }
  return house.length > SAVED_ADDRESS_FIELD_LENGTH.HOUSE
    ? SAVED_ADDRESS_VALIDATION_MESSAGES.HOUSE_TOO_LONG
    : undefined;
}

export function validateAddressForm(values: AddressFormValues): AddressFormErrors {
  const errors: AddressFormErrors = {};
  if (values.label.trim().length > SAVED_ADDRESS_FIELD_LENGTH.LABEL) {
    errors.label = ADDRESSES_TEXTS.VALIDATION_LABEL_TOO_LONG;
  }
  const addressError = validateAddressPart(values);
  if (addressError !== undefined) {
    errors.addressText = addressError;
  }
  if (values.apartment.trim().length > SAVED_ADDRESS_FIELD_LENGTH.APARTMENT) {
    errors.apartment = ADDRESSES_TEXTS.VALIDATION_APARTMENT_TOO_LONG;
  }
  return errors;
}

export function buildSavedAddressCreateInput(
  values: AddressFormValues,
): CreateSavedAddressInput | null {
  const location = resolveLocation(values);
  return location === null
    ? null
    : {
        label: normalizeClearable(values.label),
        ...location,
        apartment: normalizeClearable(values.apartment),
        isDefault: values.isDefault,
      };
}

export function buildSavedAddressUpdateInput(
  original: SavedAddress,
  values: AddressFormValues,
): UpdateSavedAddressInput | null {
  const location = resolveLocation(values);
  if (location === null) {
    return null;
  }
  const patch: UpdateSavedAddressInput = {};
  const nextLabel = normalizeClearable(values.label);
  const nextApartment = normalizeClearable(values.apartment);
  if (nextLabel !== original.label) patch.label = nextLabel;
  if (nextApartment !== original.apartment) patch.apartment = nextApartment;
  if (values.isDefault !== original.isDefault) patch.isDefault = values.isDefault;
  const locationChanged =
    location.city !== original.city ||
    location.street !== original.street ||
    location.house !== original.house ||
    location.latitude !== original.latitude ||
    location.longitude !== original.longitude;
  if (locationChanged) Object.assign(patch, location);
  return Object.keys(patch).length > 0 ? patch : null;
}
