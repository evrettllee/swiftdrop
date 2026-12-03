import { type ReactNode, useState } from 'react';
import {
  DEFAULT_NOTIFICATION_FILTERS,
  NOTIFICATION_CATEGORY_ALL,
  NOTIFICATION_CATEGORY_LABELS,
  type NotificationCategoryFilter,
  type NotificationsQueryFilters,
  NOTIFICATION_TEXTS,
  ROLE_NOTIFICATION_CATEGORIES,
} from '@/entities/notification';
import type { Role } from '@/shared/session';
import { Button } from '@/shared/ui/button';
import { ToggleChip } from '@/shared/ui/chip';
import { Sheet } from '@/shared/ui/dialog';
import type { SelectOption } from '@/shared/ui/select';
import {
  PERIOD_FILTER_OPTIONS,
  SORT_FILTER_OPTIONS,
  STATUS_FILTER_OPTIONS,
} from './NotificationFilterOptions';

const GROUP_LABEL_CLASS = 'text-caption font-semibold tracking-wide text-fg-secondary uppercase';

function FilterChipGroup<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly SelectOption<T>[];
  value: T;
  onChange: (next: T) => void;
}): ReactNode {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <span className={GROUP_LABEL_CLASS}>{label}</span>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <ToggleChip
            key={option.value}
            label={option.label}
            isPressed={value === option.value}
            onClick={() => onChange(option.value)}
          />
        ))}
      </div>
    </div>
  );
}

function FilterSheetBody({
  role,
  filters,
  onClose,
  onApply,
}: {
  role: Role;
  filters: NotificationsQueryFilters;
  onClose: () => void;
  onApply: (next: Partial<NotificationsQueryFilters>) => void;
}): ReactNode {
  const [draft, setDraft] = useState<NotificationsQueryFilters>(filters);
  const roleCategories = ROLE_NOTIFICATION_CATEGORIES[role];
  const categoryOptions: readonly SelectOption<NotificationCategoryFilter>[] = [
    { value: NOTIFICATION_CATEGORY_ALL, label: NOTIFICATION_TEXTS.FILTER_ALL },
    ...roleCategories.map((category) => ({
      value: category,
      label: NOTIFICATION_CATEGORY_LABELS[category],
    })),
  ];

  function handleReset(): void {
    onApply({
      status: DEFAULT_NOTIFICATION_FILTERS.status,
      category: DEFAULT_NOTIFICATION_FILTERS.category,
      period: DEFAULT_NOTIFICATION_FILTERS.period,
      sort: DEFAULT_NOTIFICATION_FILTERS.sort,
    });
    onClose();
  }

  return (
    <div className="flex flex-col gap-5 pb-2">
      <FilterChipGroup
        label={NOTIFICATION_TEXTS.STATUS_FILTER_LABEL}
        options={STATUS_FILTER_OPTIONS}
        value={draft.status}
        onChange={(status) => setDraft((prev) => ({ ...prev, status }))}
      />
      {roleCategories.length > 1 ? (
        <FilterChipGroup
          label={NOTIFICATION_TEXTS.FILTER_GROUP_LABEL}
          options={categoryOptions}
          value={draft.category}
          onChange={(category) => setDraft((prev) => ({ ...prev, category }))}
        />
      ) : null}
      <FilterChipGroup
        label={NOTIFICATION_TEXTS.PERIOD_FILTER_LABEL}
        options={PERIOD_FILTER_OPTIONS}
        value={draft.period}
        onChange={(period) => setDraft((prev) => ({ ...prev, period }))}
      />
      <FilterChipGroup
        label={NOTIFICATION_TEXTS.SORT_LABEL}
        options={SORT_FILTER_OPTIONS}
        value={draft.sort}
        onChange={(sort) => setDraft((prev) => ({ ...prev, sort }))}
      />
      <div className="flex flex-col gap-2 pt-2">
        <Button
          fullWidth
          onClick={() => {
            onApply({
              status: draft.status,
              category: draft.category,
              period: draft.period,
              sort: draft.sort,
            });
            onClose();
          }}
        >
          {NOTIFICATION_TEXTS.APPLY_FILTERS}
        </Button>
        <Button variant="secondary" fullWidth onClick={handleReset}>
          {NOTIFICATION_TEXTS.RESET_FILTERS}
        </Button>
      </div>
    </div>
  );
}

export function NotificationsFilterSheet({
  isOpen,
  role,
  filters,
  onClose,
  onApply,
}: {
  isOpen: boolean;
  role: Role;
  filters: NotificationsQueryFilters;
  onClose: () => void;
  onApply: (next: Partial<NotificationsQueryFilters>) => void;
}): ReactNode {
  return (
    <Sheet isOpen={isOpen} onClose={onClose} title={NOTIFICATION_TEXTS.FILTERS_SHEET_TITLE}>
      {isOpen ? (
        <FilterSheetBody role={role} filters={filters} onClose={onClose} onApply={onApply} />
      ) : null}
    </Sheet>
  );
}
