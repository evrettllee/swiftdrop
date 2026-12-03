import type { ReactNode } from 'react';
import { NotificationPreviewPopover } from './NotificationPreviewPopover';

type DesktopNotificationBarProps = {
  notificationsTo: string;
};

export function DesktopNotificationBar({
  notificationsTo,
}: DesktopNotificationBarProps): ReactNode {
  return (
    <div className="sticky top-0 z-10 hidden h-14 shrink-0 items-center justify-end border-b border-border bg-surface px-8 lg:flex">
      <NotificationPreviewPopover notificationsTo={notificationsTo} />
    </div>
  );
}
