import { ArrowsDownUpIcon, QuestionIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { COLOR_TRANSITION_CLASS, ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { isSearchTooShort, MANAGER_SEARCH_MAX_LENGTH } from '@/shared/staff-api';
import {
  SUPPORT_AUTHOR_ROLE,
  SUPPORT_SORT,
  type SupportAuthorRole,
  type SupportSort,
} from '@/shared/support-api';
import { ToggleChip } from '@/shared/ui/chip';
import { SearchField } from '@/shared/ui/search-field';
import { Select, SELECT_LABEL } from '@/shared/ui/select';
import { Tooltip } from '@/shared/ui/tooltip';
import { MANAGER_SUPPORT_TEXTS as TEXTS, ROLE_CHIPS, SORT_LABELS } from '../config/texts';

const ROLES = [SUPPORT_AUTHOR_ROLE.CLIENT, SUPPORT_AUTHOR_ROLE.COURIER] as const;

const SORT_OPTIONS = Object.values(SUPPORT_SORT).map((sort) => ({
  value: sort,
  label: SORT_LABELS[sort],
}));

type SupportToolbarProps = {
  isDesktop: boolean;
  searchText: string;
  role: SupportAuthorRole | null;
  sort: SupportSort;
  filters: ReactNode;
  onSearchChange: (text: string) => void;
  onRoleChange: (role: SupportAuthorRole | null) => void;
  onSortChange: (sort: SupportSort) => void;
};

export function SupportToolbar({
  isDesktop,
  searchText,
  role,
  sort,
  filters,
  onSearchChange,
  onRoleChange,
  onSortChange,
}: SupportToolbarProps) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-start gap-1.5">
        <SearchField
          value={searchText}
          label={TEXTS.SEARCH_LABEL}
          clearLabel={TEXTS.SEARCH_CLEAR}
          maxLength={MANAGER_SEARCH_MAX_LENGTH}
          hint={isSearchTooShort(searchText) ? TEXTS.SEARCH_TOO_SHORT : null}
          className="min-w-0 flex-1"
          placeholder={TEXTS.SEARCH_PLACEHOLDER}
          onChange={onSearchChange}
        />
        <Tooltip content={TEXTS.SEARCH_HINT}>
          <button
            type="button"
            aria-label={TEXTS.SEARCH_HINT}
            className={`grid size-11 shrink-0 place-items-center rounded-sm border border-border bg-surface text-fg-secondary hover:bg-surface-muted hover:text-fg ${COLOR_TRANSITION_CLASS}`}
          >
            <QuestionIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
          </button>
        </Tooltip>
      </div>
      <div role="group" aria-label={TEXTS.ROLES} className="flex flex-wrap gap-1.5">
        <ToggleChip
          label={TEXTS.ALL}
          isPressed={role === null}
          onClick={() => onRoleChange(null)}
        />
        {ROLES.map((item) => (
          <ToggleChip
            key={item}
            label={ROLE_CHIPS[item]}
            isPressed={role === item}
            onClick={() => onRoleChange(item)}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="shrink-0">{filters}</div>
        <Select<SupportSort>
          label={TEXTS.SORT}
          labelMode={SELECT_LABEL.HIDDEN}
          icon={isDesktop ? ArrowsDownUpIcon : undefined}
          options={SORT_OPTIONS}
          value={sort}
          onChange={onSortChange}
          className="min-w-0 max-w-full"
          selectClassName="w-full lg:w-auto lg:field-sizing-content"
        />
      </div>
    </div>
  );
}
