import type { ReactNode } from 'react';
import { NOTIFICATION_TEXTS } from '@/entities/notification';
import { Button } from '@/shared/ui/button';
import { PageTitle } from '@/shared/ui/page-title';

type NotificationsPageHeaderProps = {
  unreadCount: number;
  hasItems: boolean;
  isSelectionMode: boolean;
  isMarkingSelectedRead: boolean;
  isMarkingAllRead: boolean;
  onToggleSelectionMode: () => void;
  onMarkAllRead: () => void;
};

export function NotificationsPageHeader({
  unreadCount,
  hasItems,
  isSelectionMode,
  isMarkingSelectedRead,
  isMarkingAllRead,
  onToggleSelectionMode,
  onMarkAllRead,
}: NotificationsPageHeaderProps): ReactNode {
  const showActions = hasItems || unreadCount > 0;

  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex flex-col gap-1">
        <PageTitle>{NOTIFICATION_TEXTS.PAGE_TITLE}</PageTitle>
        <p className="text-small text-fg-secondary">
          {NOTIFICATION_TEXTS.formatUnreadSubtitle(unreadCount)}
        </p>
      </div>
      {showActions ? (
        <div className="flex flex-wrap items-center gap-2">
          {hasItems && !isSelectionMode ? (
            <Button
              variant="text"
              disabled={isMarkingSelectedRead || isMarkingAllRead}
              onClick={onToggleSelectionMode}
            >
              {NOTIFICATION_TEXTS.SELECT_MODE_ENTER}
            </Button>
          ) : null}
          <Button
            variant="secondary"
            disabled={unreadCount === 0 || isMarkingSelectedRead}
            loading={isMarkingAllRead}
            onClick={onMarkAllRead}
          >
            {isMarkingAllRead
              ? NOTIFICATION_TEXTS.MARKING_ALL_READ
              : NOTIFICATION_TEXTS.MARK_ALL_READ}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
