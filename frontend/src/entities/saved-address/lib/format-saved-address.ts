import type { AddressSuggestion } from '@/shared/api';
import type { SavedAddress } from '../api/saved-address-schemas';
import {
  SAVED_ADDRESS_FORMAT_TEXTS,
  SAVED_ADDRESS_SUGGESTION_PREFIX,
} from '../config/saved-address';

export function formatSavedAddressLine(
  address: Pick<SavedAddress, 'city' | 'street' | 'house' | 'apartment'>,
): string {
  const cityLabel = address.city.startsWith(SAVED_ADDRESS_FORMAT_TEXTS.CITY_PREFIX)
    ? address.city
    : `${SAVED_ADDRESS_FORMAT_TEXTS.CITY_PREFIX}${address.city}`;
  const parts = [cityLabel, address.street, address.house];

  if (address.apartment !== null && address.apartment !== '') {
    parts.push(SAVED_ADDRESS_FORMAT_TEXTS.apartment(address.apartment));
  }

  return parts.join(SAVED_ADDRESS_FORMAT_TEXTS.PARTS_SEPARATOR);
}

export function formatSavedAddressFieldText(
  address: Pick<SavedAddress, 'street' | 'house'>,
): string {
  return [address.street, address.house].join(SAVED_ADDRESS_FORMAT_TEXTS.FIELD_SEPARATOR);
}

export function toSavedAddressSuggestion(address: SavedAddress): AddressSuggestion {
  return {
    id: `${SAVED_ADDRESS_SUGGESTION_PREFIX}.${address.addressId}`,
    name: formatSavedAddressFieldText(address),
    details: address.city,
    point: {
      latitude: address.latitude,
      longitude: address.longitude,
    },
    parts: {
      city: address.city,
      street: address.street,
      house: address.house,
    },
  };
}

const COORDINATE_MATCH_EPSILON = 0.00001;

export type AddressMatchCandidate = {
  city: string;
  street: string;
  house: string;
  apartment: string | null;
  latitude: number;
  longitude: number;
};

function normalizePart(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeApartment(apartment: string | null): string {
  return (apartment ?? '').trim().toLowerCase();
}

export function isEquivalentSavedAddress(
  left: AddressMatchCandidate,
  right: AddressMatchCandidate,
): boolean {
  if (normalizeApartment(left.apartment) !== normalizeApartment(right.apartment)) {
    return false;
  }

  const sameParts =
    normalizePart(left.city) === normalizePart(right.city) &&
    normalizePart(left.street) === normalizePart(right.street) &&
    normalizePart(left.house) === normalizePart(right.house);

  if (sameParts) {
    return true;
  }

  return (
    Math.abs(left.latitude - right.latitude) < COORDINATE_MATCH_EPSILON &&
    Math.abs(left.longitude - right.longitude) < COORDINATE_MATCH_EPSILON
  );
}

export function hasEquivalentSavedAddress(
  addresses: readonly SavedAddress[],
  candidate: AddressMatchCandidate,
): boolean {
  return addresses.some((item) => isEquivalentSavedAddress(item, candidate));
}

export function sortSavedAddresses(addresses: readonly SavedAddress[]): SavedAddress[] {
  return [...addresses].sort((left, right) => {
    if (left.isDefault !== right.isDefault) {
      return left.isDefault ? -1 : 1;
    }

    const updatedDiff = Date.parse(right.updatedAt) - Date.parse(left.updatedAt);
    if (updatedDiff !== 0) {
      return updatedDiff;
    }

    return right.addressId - left.addressId;
  });
}
