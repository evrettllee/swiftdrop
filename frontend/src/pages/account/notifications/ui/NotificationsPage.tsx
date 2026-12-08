import { type ReactNode, useEffect, useState } from 'react';
import {
  areNotificationFiltersDefault,
  NOTIFICATION_LOAD_STATUS,
  useNotificationStore,
} from '@/entities/notification';
import { useNotificationNavigation } from '@/features/notification-center';
import { useAuthStore, useOnSessionChange } from '@/shared/session';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { NotificationsListSection } from './NotificationsListSection';
import { NotificationsPageHeader } from './NotificationsPageHeader';
import { NotificationsErrorBanner } from './NotificationsPageStates';
import { NotificationsSelectionBar } from './NotificationsSelectionBar';
import { NotificationsToolbar } from './NotificationsToolbar';

export function NotificationsPage(): ReactNode {
  const user = useAuthStore((state) => state.user);
  const unreadCount = useNotificationStore((state) => state.unreadCount ?? 0);
  const items = useNotificationStore((state) => state.items);
  const filters = useNotificationStore((state) => state.filters);
  const listStatus = useNotificationStore((state) => state.listStatus);
  const listErrorMessage = useNotificationStore((state) => state.listErrorMessage);
  const isMarkingAllRead = useNotificationStore((state) => state.isMarkingAllRead);
  const isSelectionMode = useNotificationStore((state) => state.isSelectionMode);
  const isMarkingSelectedRead = useNotificationStore((state) => state.isMarkingSelectedRead);
  const actionErrorMessage = useNotificationStore((state) => state.actionErrorMessage);
  const [searchValue, setSearchValue] = useState(filters.search);
  const handleSelectItem = useNotificationNavigation();

  useOnSessionChange(() => setSearchValue(''));
  useEffect(() => {
    if (user !== null) {
      const store = useNotificationStore.getState();
      void store.loadInitialPage();
      void store.syncUnreadCount({ silent: false });
    }
  }, [user]);

  if (user === null) {
    return null;
  }

  function handleResetFilters(): void {
    setSearchValue('');
    void useNotificationStore.getState().resetFilters();
  }

  const showToolbar = items.length > 0 || !areNotificationFiltersDefault(filters);

  return (
    <div className="flex w-full min-w-0 flex-col gap-6">
      <NotificationsPageHeader
        unreadCount={unreadCount}
        hasItems={items.length > 0}
        isSelectionMode={isSelectionMode}
        isMarkingSelectedRead={isMarkingSelectedRead}
        isMarkingAllRead={isMarkingAllRead}
        onToggleSelectionMode={() => useNotificationStore.getState().toggleSelectionMode()}
        onMarkAllRead={() => void useNotificationStore.getState().markAllRead()}
      />
      {showToolbar ? (
        <NotificationsToolbar
          role={user.role}
          filters={filters}
          searchValue={searchValue}
          onSearchInput={setSearchValue}
          onChangeFilters={(patch) => void useNotificationStore.getState().setFilters(patch)}
          onResetFilters={handleResetFilters}
        />
      ) : null}
      <NotificationsSelectionBar />
      {actionErrorMessage === null ? null : (
        <InlineAlert variant="error" title={actionErrorMessage} />
      )}
      {listStatus === NOTIFICATION_LOAD_STATUS.ERROR && items.length > 0 ? (
        <NotificationsErrorBanner
          message={listErrorMessage}
          onRetry={() => void useNotificationStore.getState().loadInitialPage()}
        />
      ) : null}
      <NotificationsListSection
        onSelect={(selected) => void handleSelectItem(selected)}
        onResetFilters={handleResetFilters}
      />
    </div>
  );
}
