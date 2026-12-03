import type { ReactNode } from 'react';
import { NOTIFICATION_TEXTS } from '@/entities/notification';
import type { NotificationItem } from '@/shared/api';
import { COLOR_TRANSITION_CLASS } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { formatNotificationTime } from '@/shared/lib/format';
import { Checkbox } from '@/shared/ui/checkbox';
import { NotificationCategoryIcon } from './NotificationCategoryIcon';

type NotificationListSelection = {
  isActive: boolean;
  isChecked: boolean;
  disabled?: boolean;
  onToggle: (notificationId: number) => void;
};

type NotificationListItemProps = {
  notification: NotificationItem;
  isPending?: boolean;
  selection?: NotificationListSelection;
  onSelect: (notification: NotificationItem) => void;
};

function NotificationItemContent({
  notification,
  isUnread,
  formattedTime,
}: {
  notification: NotificationItem;
  isUnread: boolean;
  formattedTime: string;
}): ReactNode {
  return (
    <>
      <span
        className={joinClassNames(
          'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-muted',
          isUnread ? 'text-accent' : 'text-fg-secondary',
        )}
      >
        <NotificationCategoryIcon category={notification.category} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-start justify-between gap-2">
          <span
            className={joinClassNames(
              'min-w-0 [overflow-wrap:anywhere] text-small text-fg',
              isUnread ? 'font-semibold' : 'font-medium',
            )}
          >
            {notification.title}
          </span>
          {isUnread ? (
            <span
              aria-label={NOTIFICATION_TEXTS.UNREAD_ITEM_BADGE}
              className="mt-1.5 size-2 shrink-0 rounded-full bg-accent"
            />
          ) : null}
        </span>
        <span className="[overflow-wrap:anywhere] text-small text-pretty text-fg-secondary">
          {notification.body}
        </span>
        <span className="text-caption text-fg-secondary tabular-nums">{formattedTime}</span>
      </span>
    </>
  );
}

export function NotificationListItem({
  notification,
  isPending = false,
  selection,
  onSelect,
}: NotificationListItemProps): ReactNode {
  const isUnread = !notification.isRead;
  const formattedTime = formatNotificationTime(notification.createdAt);

  if (selection?.isActive) {
    const label = NOTIFICATION_TEXTS.formatItemSelectionLabel(notification.title);
    const isDisabled = isPending || selection.disabled === true;
    const rowToneClass =
      selection.isChecked || isUnread
        ? 'bg-selected hover:bg-selected'
        : 'bg-surface hover:bg-surface-muted';

    return (
      <div
        className={joinClassNames(
          'flex w-full items-stretch border-b border-border last:border-b-0',
          COLOR_TRANSITION_CLASS,
          rowToneClass,
        )}
      >
        <div className="flex items-start pt-3.5 pl-4">
          <Checkbox
            aria-label={label}
            label={<span className="sr-only">{label}</span>}
            checked={selection.isChecked}
            disabled={isDisabled}
            onChange={() => selection.onToggle(notification.notificationId)}
          />
        </div>
        <button
          type="button"
          disabled={isDisabled}
          aria-pressed={selection.isChecked}
          data-unread={isUnread ? 'true' : 'false'}
          onClick={() => selection.onToggle(notification.notificationId)}
          className="flex min-w-0 flex-1 items-start gap-3 py-3 pr-4 pl-1 text-start disabled:cursor-not-allowed disabled:opacity-60"
        >
          <NotificationItemContent
            notification={notification}
            isUnread={isUnread}
            formattedTime={formattedTime}
          />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={isPending}
      aria-busy={isPending || undefined}
      data-unread={isUnread ? 'true' : 'false'}
      onClick={() => onSelect(notification)}
      className={joinClassNames(
        'flex w-full items-start gap-3 border-b border-border px-4 py-3 text-start last:border-b-0',
        'disabled:cursor-not-allowed disabled:opacity-60',
        COLOR_TRANSITION_CLASS,
        isUnread ? 'bg-selected hover:bg-selected' : 'bg-surface hover:bg-surface-muted',
      )}
    >
      <NotificationItemContent
        notification={notification}
        isUnread={isUnread}
        formattedTime={formattedTime}
      />
    </button>
  );
}
