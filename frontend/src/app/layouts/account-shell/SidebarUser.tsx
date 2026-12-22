import { CaretRightIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { Link, matchPath, useLocation } from 'react-router';
import { COLOR_TRANSITION_CLASS, ICON_SIZE, ICON_WEIGHT, UI_TEXTS } from '@/shared/config';
import { getInitials } from '@/shared/lib/format';
import type { AuthUser } from '@/shared/session';
import { Avatar } from '@/shared/ui/avatar';
import { Tooltip } from '@/shared/ui/tooltip';
import { TruncatedText } from '@/shared/ui/truncated-text';

type SidebarUserProps = {
  user: AuthUser;
  profileTo: string;
  alsoActiveOn?: readonly string[];
  meta?: ReactNode;
  collapsed: boolean;
};

export function SidebarUser({
  user,
  profileTo,
  alsoActiveOn = [],
  meta,
  collapsed,
}: SidebarUserProps): ReactNode {
  const { pathname } = useLocation();
  const isCurrent =
    matchPath({ path: profileTo, end: false }, pathname) !== null ||
    alsoActiveOn.some((path) => matchPath({ path, end: false }, pathname) !== null);
  const initials = getInitials(user.firstName, user.lastName);
  const fullName = `${user.firstName} ${user.lastName}`;
  const stateClass = isCurrent ? 'bg-selected text-accent' : 'text-fg hover:bg-surface-muted';

  if (collapsed) {
    return (
      <Tooltip content={UI_TEXTS.PROFILE} className="justify-center">
        <Link
          to={profileTo}
          aria-label={UI_TEXTS.PROFILE}
          aria-current={isCurrent ? 'page' : undefined}
          className={`flex size-11 items-center justify-center rounded-md ${COLOR_TRANSITION_CLASS} ${stateClass}`}
        >
          <Avatar initials={initials} src={user.avatarUrl} />
        </Link>
      </Tooltip>
    );
  }

  return (
    <Link
      to={profileTo}
      aria-label={`${UI_TEXTS.PROFILE}: ${fullName}`}
      aria-current={isCurrent ? 'page' : undefined}
      className={`flex min-h-11 w-full items-center gap-2.5 rounded-md px-2 py-1.5 ${COLOR_TRANSITION_CLASS} ${stateClass}`}
    >
      <Avatar initials={initials} src={user.avatarUrl} />
      <span className="flex min-w-0 flex-1 flex-col">
        <TruncatedText
          text={fullName}
          multiline
          className="line-clamp-2 text-small leading-snug font-semibold [overflow-wrap:anywhere]"
        />
        {meta}
      </span>
      <CaretRightIcon
        size={ICON_SIZE.SMALL}
        weight={ICON_WEIGHT}
        aria-hidden="true"
        className={isCurrent ? 'shrink-0 text-accent' : 'shrink-0 text-fg-secondary'}
      />
    </Link>
  );
}
