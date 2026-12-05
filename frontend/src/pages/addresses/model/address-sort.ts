import { formatSavedAddressLine, type SavedAddress } from '@/entities/saved-address';
import { APP_LOCALE } from '@/shared/config';

export const ADDRESS_SORT = {
  RECENT: 'recent',
  NAME_ASC: 'name-asc',
  NAME_DESC: 'name-desc',
  OLDEST: 'oldest',
} as const;

export const ADDRESS_SORTS = [
  ADDRESS_SORT.RECENT,
  ADDRESS_SORT.NAME_ASC,
  ADDRESS_SORT.NAME_DESC,
  ADDRESS_SORT.OLDEST,
] as const;

export type AddressSort = (typeof ADDRESS_SORTS)[number];

const NAME_COLLATOR = new Intl.Collator(APP_LOCALE, {
  sensitivity: 'base',
  numeric: true,
});

export function resolveAddressDisplayName(address: SavedAddress): string {
  const trimmed = address.label?.trim() ?? '';

  return trimmed.length > 0 ? trimmed : formatSavedAddressLine(address);
}

function parseTimestamp(value: string): number {
  const parsed = Date.parse(value);

  return Number.isFinite(parsed) ? parsed : 0;
}

function compareRecent(left: SavedAddress, right: SavedAddress): number {
  const updatedDiff = parseTimestamp(right.updatedAt) - parseTimestamp(left.updatedAt);

  return updatedDiff !== 0 ? updatedDiff : right.addressId - left.addressId;
}

function compareOldest(left: SavedAddress, right: SavedAddress): number {
  const updatedDiff = parseTimestamp(left.updatedAt) - parseTimestamp(right.updatedAt);

  return updatedDiff !== 0 ? updatedDiff : left.addressId - right.addressId;
}

function compareByName(left: SavedAddress, right: SavedAddress, isDescending: boolean): number {
  const nameA = resolveAddressDisplayName(left);
  const nameB = resolveAddressDisplayName(right);
  const nameDiff = isDescending
    ? NAME_COLLATOR.compare(nameB, nameA)
    : NAME_COLLATOR.compare(nameA, nameB);

  return nameDiff !== 0 ? nameDiff : compareRecent(left, right);
}

export function sortAddressesForList(
  addresses: readonly SavedAddress[],
  sort: AddressSort,
): SavedAddress[] {
  return [...addresses].sort((left, right) => {
    if (left.isDefault !== right.isDefault) {
      return left.isDefault ? -1 : 1;
    }

    switch (sort) {
      case ADDRESS_SORT.RECENT:
        return compareRecent(left, right);
      case ADDRESS_SORT.OLDEST:
        return compareOldest(left, right);
      case ADDRESS_SORT.NAME_ASC:
        return compareByName(left, right, false);
      case ADDRESS_SORT.NAME_DESC:
        return compareByName(left, right, true);
    }
  });
}
