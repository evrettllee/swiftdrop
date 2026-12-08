import { ArrowRightIcon, BellIcon } from '@phosphor-icons/react';
import { type ReactNode, useState } from 'react';
import { NOTIFICATION_TEXTS, useNotificationStore } from '@/entities/notification';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { COUNT_BADGE_PLACEMENT, CountBadge } from '@/shared/ui/badge';
import { Button, LinkButton } from '@/shared/ui/button';
import { IconButton } from '@/shared/ui/icon-button';
import { Popover, POPOVER_ALIGN, POPOVER_KIND } from '@/shared/ui/popover';
import { useNotificationNavigation } from '../model/useNotificationNavigation';
import { NotificationPreviewBody } from './NotificationPreviewBody';

type NotificationPreviewPopoverProps = {
  notificationsTo: string;
};

export function NotificationPreviewPopover({
  notificationsTo,
}: NotificationPreviewPopoverProps): ReactNode {
  const [isOpen, setIsOpen] = useState(false);
  const unreadCount = useNotificationStore((state) => state.unreadCount ?? 0);
  const isMarkingAllRead = useNotificationStore((state) => state.isMarkingAllRead);
  const handleNavigate = useNotificationNavigation();

  function handleOpenChange(nextOpen: boolean): void {
    setIsOpen(nextOpen);
    if (nextOpen) {
      const store = useNotificationStore.getState();
      store.clearActionError();
      void store.loadPreview();
      void store.syncUnreadCount({ silent: false });
    }
  }

  return (
    <Popover
      isOpen={isOpen}
      onOpenChange={handleOpenChange}
      label={NOTIFICATION_TEXTS.PREVIEW_TITLE}
      align={POPOVER_ALIGN.END}
      kind={POPOVER_KIND.DIALOG}
      panelClassName="w-[min(calc(100vw-2rem),432px)] rounded-xl border border-border bg-surface shadow-xl"
      trigger={(props) => (
        <IconButton
          {...props}
          aria-label={NOTIFICATION_TEXTS.formatBellLabel(unreadCount)}
          className={joinClassNames(isOpen ? 'bg-selected text-accent' : '')}
        >
          <span className="relative flex shrink-0">
            <BellIcon size={ICON_SIZE.LARGE} weight={ICON_WEIGHT} aria-hidden="true" />
            <CountBadge count={unreadCount} placement={COUNT_BADGE_PLACEMENT.ICON} />
          </span>
        </IconButton>
      )}
    >
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
        <h2 className="shrink-0 text-body font-semibold whitespace-nowrap text-fg">
          {NOTIFICATION_TEXTS.PREVIEW_TITLE}
        </h2>
        {unreadCount > 0 ? (
          <Button
            variant="text"
            loading={isMarkingAllRead}
            onClick={() => void useNotificationStore.getState().markAllRead()}
          >
            {NOTIFICATION_TEXTS.MARK_ALL_READ}
          </Button>
        ) : null}
      </div>
      <NotificationPreviewBody
        onSelect={(item) => void handleNavigate(item, () => setIsOpen(false))}
      />
      <div className="border-t border-border p-2">
        <LinkButton to={notificationsTo} variant="text" fullWidth onClick={() => setIsOpen(false)}>
          <span>{NOTIFICATION_TEXTS.VIEW_ALL}</span>
          <ArrowRightIcon size={ICON_SIZE.SMALL} weight={ICON_WEIGHT} aria-hidden="true" />
        </LinkButton>
      </div>
    </Popover>
  );
}
