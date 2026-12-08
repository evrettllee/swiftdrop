import {
  type AddressMatchCandidate,
  type CreateSavedAddressInput,
  hasEquivalentSavedAddress,
  isEquivalentSavedAddress,
  type SavedAddress,
} from '@/entities/saved-address';
import {
  API_ERROR_MESSAGES,
  type AddressParts,
  ApiError,
  getApiErrorMessage,
  HTTP_STATUS,
} from '@/shared/api';
import type { RoutePointKind } from '@/shared/config';
import type { GeoPoint } from '@/shared/lib/geo';
import { showToast } from '@/shared/ui/toast';
import { CHECKOUT_SAVE_ADDRESS_TEXTS } from '../config/texts';

export type CheckoutPointSnapshot = {
  point: GeoPoint | null;
  parts: AddressParts | null;
  apartment: string;
};

export function toSavedAddressCandidate(
  snapshot: CheckoutPointSnapshot,
): AddressMatchCandidate | null {
  if (snapshot.point === null || snapshot.parts === null) {
    return null;
  }

  const city = snapshot.parts.city?.trim() ?? '';
  const street = snapshot.parts.street?.trim() ?? '';
  const house = snapshot.parts.house?.trim() ?? '';

  if (city === '' || street === '' || house === '') {
    return null;
  }

  const apartment = snapshot.apartment.trim();

  return {
    city,
    street,
    house,
    apartment: apartment.length > 0 ? apartment : null,
    latitude: snapshot.point.latitude,
    longitude: snapshot.point.longitude,
  };
}

export function canOfferSavePoint(
  isClient: boolean,
  savedItems: readonly SavedAddress[],
  snapshot: CheckoutPointSnapshot,
): boolean {
  if (!isClient) {
    return false;
  }

  const candidate = toSavedAddressCandidate(snapshot);

  return candidate !== null && !hasEquivalentSavedAddress(savedItems, candidate);
}

export function collectAddressesToSave(
  entries: readonly { kind: RoutePointKind; checked: boolean; snapshot: CheckoutPointSnapshot }[],
  existingItems: readonly SavedAddress[],
): CreateSavedAddressInput[] {
  const uniqueCandidates: AddressMatchCandidate[] = [];

  for (const entry of entries) {
    if (!entry.checked) {
      continue;
    }

    const candidate = toSavedAddressCandidate(entry.snapshot);
    if (candidate === null || hasEquivalentSavedAddress(existingItems, candidate)) {
      continue;
    }

    if (!uniqueCandidates.some((seen) => isEquivalentSavedAddress(seen, candidate))) {
      uniqueCandidates.push(candidate);
    }
  }

  return uniqueCandidates.map((candidate) => ({
    label: null,
    ...candidate,
    isDefault: false,
  }));
}

function notifySaveFailure(error: unknown): void {
  if (typeof window === 'undefined') {
    return;
  }

  const isLimit = error instanceof ApiError && error.status === HTTP_STATUS.CONFLICT;

  showToast({
    key: CHECKOUT_SAVE_ADDRESS_TEXTS.TOAST_KEY,
    variant: isLimit ? 'warning' : 'error',
    title: isLimit
      ? CHECKOUT_SAVE_ADDRESS_TEXTS.LIMIT_TITLE
      : CHECKOUT_SAVE_ADDRESS_TEXTS.ERROR_TITLE,
    text: isLimit
      ? CHECKOUT_SAVE_ADDRESS_TEXTS.LIMIT_TEXT
      : `${getApiErrorMessage(error, API_ERROR_MESSAGES.GENERIC)} ${CHECKOUT_SAVE_ADDRESS_TEXTS.ERROR_CONTINUE_SUFFIX}`,
  });
}

export async function persistCheckedCheckoutAddresses(params: {
  isClient: boolean;
  entries: readonly { kind: RoutePointKind; checked: boolean; snapshot: CheckoutPointSnapshot }[];
  getExistingItems: () => readonly SavedAddress[];
  ensureLoaded: () => Promise<void>;
  createItem: (input: CreateSavedAddressInput) => Promise<SavedAddress | null>;
  reloadCache: () => Promise<void>;
  resetSavedFlags: () => void;
}): Promise<void> {
  if (!params.isClient || !params.entries.some((entry) => entry.checked)) {
    return;
  }

  await params.ensureLoaded().catch(() => undefined);
  const toCreate = collectAddressesToSave(params.entries, params.getExistingItems());
  let savedCount = 0;

  for (const input of toCreate) {
    try {
      const created = await params.createItem(input);
      if (created !== null) {
        savedCount += 1;
      }
    } catch (error) {
      notifySaveFailure(error);
      if (error instanceof ApiError && error.status === HTTP_STATUS.CONFLICT) {
        break;
      }
    }
  }

  if (savedCount > 0) {
    params.resetSavedFlags();
    void params.reloadCache().catch(() => undefined);
  }
}
