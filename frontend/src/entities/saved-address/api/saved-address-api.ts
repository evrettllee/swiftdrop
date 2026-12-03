import { http, type HttpOptions } from '@/shared/api';
import { SAVED_ADDRESSES_API_PATHS } from '../config/saved-address';
import {
  type CreateSavedAddressInput,
  createSavedAddressSchema,
  type SavedAddress,
  savedAddressListSchema,
  savedAddressSchema,
  type UpdateSavedAddressInput,
  updateSavedAddressSchema,
} from './saved-address-schemas';

export async function listSavedAddresses(options: HttpOptions = {}): Promise<SavedAddress[]> {
  const response = await http.get(SAVED_ADDRESSES_API_PATHS.ROOT, options);

  return savedAddressListSchema.parse(response);
}

export async function createSavedAddress(
  input: CreateSavedAddressInput,
  options: HttpOptions = {},
): Promise<SavedAddress> {
  const payload = createSavedAddressSchema.parse(input);
  const response = await http.post(SAVED_ADDRESSES_API_PATHS.ROOT, payload, options);

  return savedAddressSchema.parse(response);
}

export async function updateSavedAddress(
  addressId: number,
  input: UpdateSavedAddressInput,
  options: HttpOptions = {},
): Promise<SavedAddress> {
  const payload = updateSavedAddressSchema.parse(input);
  const response = await http.patch(SAVED_ADDRESSES_API_PATHS.byId(addressId), payload, options);

  return savedAddressSchema.parse(response);
}

export async function deleteSavedAddress(
  addressId: number,
  options: HttpOptions = {},
): Promise<void> {
  await http.delete(SAVED_ADDRESSES_API_PATHS.byId(addressId), options);
}
