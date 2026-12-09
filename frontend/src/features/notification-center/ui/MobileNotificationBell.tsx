import { BellIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { Link, useMatch } from 'react-router';
import { NOTIFICATION_TEXTS, useNotificationStore } from '@/entities/notification';
import { COLOR_TRANSITION_CLASS, ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { COUNT_BADGE_PLACEMENT, CountBadge } from '@/shared/ui/badge';

type MobileNotificationBellProps = {
  to: string;
};

export function MobileNotificationBell({ to }: MobileNotificationBellProps): ReactNode {
  const unreadCount = useNotificationStore((state) => state.unreadCount ?? 0);
  const isCurrent = useMatch(to) !== null;

  return (
    <Link
      to={to}
      aria-current={isCurrent ? 'page' : undefined}
      aria-label={NOTIFICATION_TEXTS.formatBellLabel(unreadCount)}
      className={joinClassNames(
        'me-0.5 flex size-11 shrink-0 items-center justify-center rounded-md hover:bg-selected',
        COLOR_TRANSITION_CLASS,
        isCurrent ? 'bg-selected text-accent' : 'text-fg',
      )}
    >
      <span className="relative flex shrink-0">
        <BellIcon size={ICON_SIZE.LARGE} weight={ICON_WEIGHT} aria-hidden="true" />
        <CountBadge count={unreadCount} placement={COUNT_BADGE_PLACEMENT.ICON} />
      </span>
    </Link>
  );
}
