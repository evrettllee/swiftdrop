import { CaretDownIcon } from '@phosphor-icons/react';
import { useId } from 'react';
import { MANAGED_ROLE, type ManagedRole } from '@/entities/admin-user';
import {
  ADMIN_USER_SORT,
  ADMIN_USER_SORTS,
  type AdminUserSort,
} from '../config/admin-user';
import { COLOR_TRANSITION_CLASS, ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { Select, SELECT_LABEL } from '@/shared/ui/select';
import { ADMIN_USERS_TEXTS as TEXTS } from '../config/texts';

function fullSortLabel(sort: AdminUserSort, role: ManagedRole): string {
  const labels: Record<AdminUserSort, string> = {
    newest: TEXTS.SORT_NEWEST,
    oldest: TEXTS.SORT_OLDEST,
    name: TEXTS.SORT_NAME,
    name_desc: TEXTS.SORT_NAME_DESC,
    phone: TEXTS.SORT_PHONE,
    phone_desc: TEXTS.SORT_PHONE_DESC,
    vehicle: TEXTS.SORT_VEHICLE,
    vehicle_desc: TEXTS.SORT_VEHICLE_DESC,
    orders_desc: role === MANAGED_ROLE.COURIER ? TEXTS.SORT_DELIVERED_DESC : TEXTS.SORT_ORDERS_DESC,
    orders: role === MANAGED_ROLE.COURIER ? TEXTS.SORT_DELIVERED : TEXTS.SORT_ORDERS,
    status: TEXTS.SORT_STATUS,
    status_desc: TEXTS.SORT_STATUS_DESC,
  };

  return labels[sort];
}

function shortSortLabel(sort: AdminUserSort, role: ManagedRole): string {
  const labels: Record<AdminUserSort, string> = {
    newest: TEXTS.SORT_NEWEST_SHORT,
    oldest: TEXTS.SORT_OLDEST_SHORT,
    name: TEXTS.SORT_NAME_SHORT,
    name_desc: TEXTS.SORT_NAME_DESC_SHORT,
    phone: TEXTS.SORT_PHONE_SHORT,
    phone_desc: TEXTS.SORT_PHONE_DESC_SHORT,
    vehicle: TEXTS.SORT_VEHICLE_SHORT,
    vehicle_desc: TEXTS.SORT_VEHICLE_DESC_SHORT,
    orders_desc:
      role === MANAGED_ROLE.COURIER
        ? TEXTS.SORT_DELIVERED_DESC_SHORT
        : TEXTS.SORT_ORDERS_DESC_SHORT,
    orders: role === MANAGED_ROLE.COURIER ? TEXTS.SORT_DELIVERED_SHORT : TEXTS.SORT_ORDERS_SHORT,
    status: TEXTS.SORT_STATUS_SHORT,
    status_desc: TEXTS.SORT_STATUS_DESC_SHORT,
  };

  return labels[sort];
}

function sortsForRole(role: ManagedRole): readonly AdminUserSort[] {
  return ADMIN_USER_SORTS.filter((sort) => {
    if (sort === ADMIN_USER_SORT.VEHICLE || sort === ADMIN_USER_SORT.VEHICLE_DESC) {
      return role === MANAGED_ROLE.COURIER;
    }

    if (sort === ADMIN_USER_SORT.ORDERS || sort === ADMIN_USER_SORT.ORDERS_DESC) {
      return role !== MANAGED_ROLE.MANAGER;
    }

    return true;
  });
}

type SortSelectProps = {
  role: ManagedRole;
  isDesktop: boolean;
  value: AdminUserSort;
  onChange: (sort: AdminUserSort) => void;
};

function isSort(value: string): value is AdminUserSort {
  return ADMIN_USER_SORTS.some((sort) => sort === value);
}

export function SortSelect({ role, isDesktop, value, onChange }: SortSelectProps) {
  const id = useId();
  const visibleSorts = sortsForRole(role);

  if (!isDesktop) {
    return (
      <Select<AdminUserSort>
        label={TEXTS.SORT}
        labelMode={SELECT_LABEL.HIDDEN}
        options={visibleSorts.map((sort) => ({
          value: sort,
          label: shortSortLabel(sort, role),
          fullLabel: fullSortLabel(sort, role),
        }))}
        value={value}
        onChange={onChange}
        className="min-w-0 grow basis-0"
      />
    );
  }

  return (
    <div
      className={`relative ms-auto flex h-11 items-center rounded-sm border border-border bg-surface shadow-sm focus-within:border-accent hover:bg-surface-muted ${COLOR_TRANSITION_CLASS}`}
    >
      <label htmlFor={id} className="ps-3 text-body whitespace-nowrap text-fg-secondary">
        {TEXTS.SORT}:
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => {
          if (isSort(event.target.value)) {
            onChange(event.target.value);
          }
        }}
        className="h-full cursor-pointer appearance-none bg-transparent ps-2 pe-10 text-body text-fg outline-none field-sizing-content"
      >
        {visibleSorts.map((sort) => (
          <option key={sort} value={sort}>
            {fullSortLabel(sort, role)}
          </option>
        ))}
      </select>
      <CaretDownIcon
        size={ICON_SIZE.MEDIUM}
        weight={ICON_WEIGHT}
        aria-hidden="true"
        className="pointer-events-none absolute end-3 text-fg-secondary"
      />
    </div>
  );
}
