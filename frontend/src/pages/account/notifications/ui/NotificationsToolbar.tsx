import { FunnelIcon } from '@phosphor-icons/react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  areNotificationFiltersDefault,
  countActiveNotificationFilters,
  NOTIFICATION_SEARCH_DEBOUNCE_MS,
  NOTIFICATION_SEARCH_MAX_LENGTH,
  type NotificationsQueryFilters,
  NOTIFICATION_TEXTS,
} from '@/entities/notification';
import { DESKTOP_MEDIA_QUERY, ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { useMediaQuery } from '@/shared/lib/dom';
import type { Role } from '@/shared/session';
import { COUNT_BADGE_PLACEMENT, CountBadge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { SearchField } from '@/shared/ui/search-field';
import {
  NotificationsCategoryRow,
  NotificationsDesktopSelects,
} from './NotificationsDesktopControls';
import { NotificationsFilterSheet } from './NotificationsFilterSheet';

function useDebouncedSearch(
  onSearchInput: (value: string) => void,
  onChangeFilters: (patch: Partial<NotificationsQueryFilters>) => void,
): (nextValue: string) => void {
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    },
    [],
  );

  return (nextValue) => {
    onSearchInput(nextValue);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (nextValue.trim() === '') {
      onChangeFilters({ search: '' });
      return;
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      onChangeFilters({ search: nextValue });
    }, NOTIFICATION_SEARCH_DEBOUNCE_MS);
  };
}

type NotificationsToolbarProps = {
  role: Role;
  filters: NotificationsQueryFilters;
  searchValue: string;
  onSearchInput: (value: string) => void;
  onChangeFilters: (patch: Partial<NotificationsQueryFilters>) => void;
  onResetFilters: () => void;
};

export function NotificationsToolbar({
  role,
  filters,
  searchValue,
  onSearchInput,
  onChangeFilters,
  onResetFilters,
}: NotificationsToolbarProps): ReactNode {
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const handleSearchChange = useDebouncedSearch(onSearchInput, onChangeFilters);
  const hasCustomFilters = !areNotificationFiltersDefault(filters);
  const activeCount = countActiveNotificationFilters(filters);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 min-[40rem]:flex-row min-[40rem]:flex-wrap min-[40rem]:items-center">
        <SearchField
          value={searchValue}
          label={NOTIFICATION_TEXTS.SEARCH_LABEL}
          placeholder={NOTIFICATION_TEXTS.SEARCH_PLACEHOLDER}
          clearLabel={NOTIFICATION_TEXTS.SEARCH_CLEAR}
          maxLength={NOTIFICATION_SEARCH_MAX_LENGTH}
          className="min-w-0 min-[40rem]:w-auto min-[40rem]:flex-1 lg:min-w-60"
          onChange={handleSearchChange}
        />
        {isDesktop ? (
          <NotificationsDesktopSelects filters={filters} onChangeFilters={onChangeFilters} />
        ) : (
          <Button
            variant="secondary"
            aria-haspopup="dialog"
            aria-expanded={isSheetOpen}
            className="self-start min-[40rem]:self-auto"
            icon={<FunnelIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />}
            onClick={() => setIsSheetOpen(true)}
          >
            {NOTIFICATION_TEXTS.FILTERS_BUTTON}
            <CountBadge count={activeCount} placement={COUNT_BADGE_PLACEMENT.INLINE} />
          </Button>
        )}
      </div>
      {isDesktop ? (
        <NotificationsCategoryRow
          role={role}
          filters={filters}
          hasCustomFilters={hasCustomFilters}
          onChangeFilters={onChangeFilters}
          onResetFilters={onResetFilters}
        />
      ) : null}
      <NotificationsFilterSheet
        isOpen={!isDesktop && isSheetOpen}
        role={role}
        filters={filters}
        onClose={() => setIsSheetOpen(false)}
        onApply={onChangeFilters}
      />
    </div>
  );
}
