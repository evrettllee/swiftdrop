import type { addresses } from '@/database/schema';
import type { SavedAddress } from '../types/addresses.types';

type AddressRecord = typeof addresses.$inferSelect;

export function toSavedAddress(row: AddressRecord): SavedAddress {
  return {
    addressId: row.addressId,
    label: row.label,
    city: row.city,
    street: row.street,
    house: row.house,
    apartment: row.apartment,
    latitude: row.latitude,
    longitude: row.longitude,
    isDefault: row.isDefault,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
