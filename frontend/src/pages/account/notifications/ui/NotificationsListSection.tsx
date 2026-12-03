import { BellIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import {
  areNotificationFiltersDefault,
  groupNotificationsByDate,
  NOTIFICATION_LOAD_STATUS,
  NOTIFICATION_TEXTS,
  useNotificationStore,
} from '@/entities/notification';
import { NotificationListItem } from '@/features/notification-center';
import type { NotificationItem } from '@/shared/api';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { NotificationsErrorBanner, NotificationsListSkeleton } from './NotificationsPageStates';

type NotificationsListSectionProps = {
  onSelect: (item: NotificationItem) => void;
  onResetFilters: () => void;
};

function EmptyNotificationsCard({
  isDefaultFilters,
  onResetFilters,
}: {
  isDefaultFilters: boolean;
  onResetFilters: () => void;
}): ReactNode {
  return (
    <div className="rounded-xl border border-border bg-surface shadow-sm">
      <EmptyState
        icon={BellIcon}
        title={
          isDefaultFilters ? NOTIFICATION_TEXTS.EMPTY_TITLE : NOTIFICATION_TEXTS.EMPTY_FILTER_TITLE
        }
        text={
          isDefaultFilters
            ? NOTIFICATION_TEXTS.EMPTY_DESCRIPTION
            : NOTIFICATION_TEXTS.EMPTY_FILTER_DESCRIPTION
        }
      >
        {isDefaultFilters ? null : (
          <Button variant="secondary" onClick={onResetFilters}>
            {NOTIFICATION_TEXTS.RESET_FILTERS}
          </Button>
        )}
      </EmptyState>
    </div>
  );
}

export function NotificationsListSection({
  onSelect,
  onResetFilters,
}: NotificationsListSectionProps): ReactNode {
  const items = useNotificationStore((state) => state.items);
  const filters = useNotificationStore((state) => state.filters);
  const nextCursor = useNotificationStore((state) => state.nextCursor);
  const listStatus = useNotificationStore((state) => state.listStatus);
  const listErrorMessage = useNotificationStore((state) => state.listErrorMessage);
  const isLoadingMore = useNotificationStore((state) => state.isLoadingMore);
  const loadMoreErrorMessage = useNotificationStore((state) => state.loadMoreErrorMessage);
  const pendingReadIds = useNotificationStore((state) => state.pendingReadIds);
  const isSelectionMode = useNotificationStore((state) => state.isSelectionMode);
  const selectedIds = useNotificationStore((state) => state.selectedIds);
  const isMarkingSelectedRead = useNotificationStore((state) => state.isMarkingSelectedRead);
  const selectedSet = new Set(selectedIds);

  if (listStatus === NOTIFICATION_LOAD_STATUS.LOADING && items.length === 0) {
    return <NotificationsListSkeleton />;
  }
  if (listStatus === NOTIFICATION_LOAD_STATUS.ERROR && items.length === 0) {
    return (
      <NotificationsErrorBanner
        message={listErrorMessage}
        onRetry={() => void useNotificationStore.getState().loadInitialPage()}
      />
    );
  }
  if (items.length === 0) {
    return (
      <EmptyNotificationsCard
        isDefaultFilters={areNotificationFiltersDefault(filters)}
        onResetFilters={onResetFilters}
      />
    );
  }

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
      {groupNotificationsByDate(items).map((group) => (
        <div key={group.key}>
          <div className="border-b border-border bg-surface-muted px-4 py-2">
            <h2 className="text-caption font-semibold tracking-wide text-fg-secondary uppercase">
              {group.label}
            </h2>
          </div>
          {group.items.map((item) => (
            <NotificationListItem
              key={item.notificationId}
              notification={item}
              isPending={pendingReadIds[item.notificationId] === true}
              selection={{
                isActive: isSelectionMode,
                isChecked: selectedSet.has(item.notificationId),
                disabled: isMarkingSelectedRead,
                onToggle: (notificationId) =>
                  useNotificationStore.getState().toggleSelectNotification(notificationId),
              }}
              onSelect={onSelect}
            />
          ))}
        </div>
      ))}
      {nextCursor === null && loadMoreErrorMessage === null ? null : (
        <div className="flex flex-col items-center gap-3 border-t border-border p-4">
          {loadMoreErrorMessage === null ? null : (
            <InlineAlert variant="error" title={loadMoreErrorMessage} />
          )}
          {nextCursor === null ? null : (
            <Button
              variant="secondary"
              loading={isLoadingMore}
              onClick={() => void useNotificationStore.getState().loadMore()}
            >
              {isLoadingMore ? NOTIFICATION_TEXTS.LOADING_MORE : NOTIFICATION_TEXTS.LOAD_MORE}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
