import { type SavedAddress, toSavedAddressSuggestion } from '@/entities/saved-address';
import type { AddressParts, AddressSuggestion } from '@/shared/api';
import type { RoutePointKind } from '@/shared/config';
import type { GeoPoint } from '@/shared/lib/geo';

export function applySavedAddressToPoint(params: {
  kind: RoutePointKind;
  address: SavedAddress;
  selectSuggestion: (kind: RoutePointKind, suggestion: AddressSuggestion) => void;
  setApartmentValue: (kind: RoutePointKind, apartment: string) => void;
}): void {
  params.selectSuggestion(params.kind, toSavedAddressSuggestion(params.address));
  params.setApartmentValue(params.kind, params.address.apartment ?? '');
}

export function isSavedAddressSelectedForPoint(
  address: SavedAddress,
  point: GeoPoint | null,
  parts: AddressParts | null,
  apartmentValue: string,
): boolean {
  if (point === null || parts === null) {
    return false;
  }

  return (
    point.latitude === address.latitude &&
    point.longitude === address.longitude &&
    parts.city === address.city &&
    parts.street === address.street &&
    parts.house === address.house &&
    (address.apartment ?? '') === apartmentValue.trim()
  );
}
