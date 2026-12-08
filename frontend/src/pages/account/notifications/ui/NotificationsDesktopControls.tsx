import type { ReactNode } from 'react';
import {
  NOTIFICATION_CATEGORY_ALL,
  NOTIFICATION_CATEGORY_LABELS,
  type NotificationsQueryFilters,
  NOTIFICATION_TEXTS,
  ROLE_NOTIFICATION_CATEGORIES,
} from '@/entities/notification';
import type { Role } from '@/shared/session';
import { Button } from '@/shared/ui/button';
import { ToggleChip } from '@/shared/ui/chip';
import { Select, SELECT_LABEL } from '@/shared/ui/select';
import {
  PERIOD_FILTER_OPTIONS,
  SORT_FILTER_OPTIONS,
  STATUS_FILTER_OPTIONS,
} from './NotificationFilterOptions';

export function NotificationsDesktopSelects({
  filters,
  onChangeFilters,
}: {
  filters: NotificationsQueryFilters;
  onChangeFilters: (patch: Partial<NotificationsQueryFilters>) => void;
}): ReactNode {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Select
        label={NOTIFICATION_TEXTS.STATUS_FILTER_LABEL}
        labelMode={SELECT_LABEL.INLINE}
        options={STATUS_FILTER_OPTIONS}
        value={filters.status}
        onChange={(status) => onChangeFilters({ status })}
      />
      <Select
        label={NOTIFICATION_TEXTS.PERIOD_FILTER_LABEL}
        labelMode={SELECT_LABEL.INLINE}
        options={PERIOD_FILTER_OPTIONS}
        value={filters.period}
        onChange={(period) => onChangeFilters({ period })}
      />
      <Select
        label={NOTIFICATION_TEXTS.SORT_LABEL}
        labelMode={SELECT_LABEL.INLINE}
        options={SORT_FILTER_OPTIONS}
        value={filters.sort}
        onChange={(sort) => onChangeFilters({ sort })}
      />
    </div>
  );
}

export function NotificationsCategoryRow({
  role,
  filters,
  hasCustomFilters,
  onChangeFilters,
  onResetFilters,
}: {
  role: Role;
  filters: NotificationsQueryFilters;
  hasCustomFilters: boolean;
  onChangeFilters: (patch: Partial<NotificationsQueryFilters>) => void;
  onResetFilters: () => void;
}): ReactNode {
  const roleCategories = ROLE_NOTIFICATION_CATEGORIES[role];
  if (roleCategories.length <= 1 && !hasCustomFilters) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {roleCategories.length > 1 ? (
        <div
          role="group"
          aria-label={NOTIFICATION_TEXTS.FILTER_GROUP_LABEL}
          className="flex flex-wrap gap-2"
        >
          <ToggleChip
            label={NOTIFICATION_TEXTS.FILTER_ALL}
            isPressed={filters.category === NOTIFICATION_CATEGORY_ALL}
            onClick={() => onChangeFilters({ category: NOTIFICATION_CATEGORY_ALL })}
          />
          {roleCategories.map((category) => (
            <ToggleChip
              key={category}
              label={NOTIFICATION_CATEGORY_LABELS[category]}
              isPressed={filters.category === category}
              onClick={() => onChangeFilters({ category })}
            />
          ))}
        </div>
      ) : (
        <span />
      )}
      {hasCustomFilters ? (
        <Button variant="text" onClick={onResetFilters}>
          {NOTIFICATION_TEXTS.RESET_FILTERS}
        </Button>
      ) : null}
    </div>
  );
}
