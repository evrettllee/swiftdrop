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
import { CursorFeedFooter } from '@/shared/ui/pagination';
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
  );
}

function NotificationsSectionFooter() {
  const shown = useNotificationStore((state) => state.items.length);
  const nextCursor = useNotificationStore((state) => state.nextCursor);
  const total = useNotificationStore((state) => state.total);
  const batchSize = useNotificationStore((state) => state.batchSize);
  const isLoadingMore = useNotificationStore((state) => state.isLoadingMore);
  const loadMoreErrorMessage = useNotificationStore((state) => state.loadMoreErrorMessage);

  return (
    <div className="border-t border-border p-4">
      <CursorFeedFooter
        shown={shown}
        total={total}
        pageSize={batchSize}
        hasMore={nextCursor !== null}
        isLoading={isLoadingMore}
        showMoreLabel={
          isLoadingMore ? NOTIFICATION_TEXTS.LOADING_MORE : NOTIFICATION_TEXTS.LOAD_MORE
        }
        errorMessage={loadMoreErrorMessage}
        onPageSizeChange={(size) => void useNotificationStore.getState().setBatchSize(size)}
        onShowMore={() => void useNotificationStore.getState().loadMore()}
      />
    </div>
  );
}

export function NotificationsListSection({
  onSelect,
  onResetFilters,
}: NotificationsListSectionProps): ReactNode {
  const items = useNotificationStore((state) => state.items);
  const filters = useNotificationStore((state) => state.filters);
  const listStatus = useNotificationStore((state) => state.listStatus);
  const listErrorMessage = useNotificationStore((state) => state.listErrorMessage);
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
      <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
        <EmptyNotificationsCard
          isDefaultFilters={areNotificationFiltersDefault(filters)}
          onResetFilters={onResetFilters}
        />
        <NotificationsSectionFooter />
      </section>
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
      <NotificationsSectionFooter />
    </section>
  );
}
