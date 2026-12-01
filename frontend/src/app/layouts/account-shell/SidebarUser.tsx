import type { ReactNode } from 'react';
import { Link, matchPath, useLocation } from 'react-router';
import { COLOR_TRANSITION_CLASS, UI_TEXTS } from '@/shared/config';
import { getInitials } from '@/shared/lib/format';
import type { AuthUser } from '@/shared/session';
import { Avatar } from '@/shared/ui/avatar';
import { Tooltip } from '@/shared/ui/tooltip';

type SidebarUserProps = {
  user: AuthUser;
  profileTo: string;
  collapsed: boolean;
};

export function SidebarUser({ user, profileTo, collapsed }: SidebarUserProps): ReactNode {
  const { pathname } = useLocation();
  const isCurrent = matchPath({ path: profileTo, end: false }, pathname) !== null;
  const initials = getInitials(user.firstName, user.lastName);
  const fullName = `${user.firstName} ${user.lastName}`;
  const stateClass = isCurrent ? 'bg-selected text-accent' : 'text-fg hover:bg-surface-muted';

  if (collapsed) {
    return (
      <Tooltip content={UI_TEXTS.PROFILE} className="mt-auto justify-center">
        <Link
          to={profileTo}
          aria-label={UI_TEXTS.PROFILE}
          aria-current={isCurrent ? 'page' : undefined}
          className={`flex size-11 items-center justify-center rounded-md ${COLOR_TRANSITION_CLASS} ${stateClass}`}
        >
          <Avatar initials={initials} />
        </Link>
      </Tooltip>
    );
  }

  return (
    <Link
      to={profileTo}
      aria-label={`${UI_TEXTS.PROFILE}: ${fullName}`}
      aria-current={isCurrent ? 'page' : undefined}
      className={`mt-auto flex min-h-11 items-center gap-3 rounded-md px-3 py-1.5 ${COLOR_TRANSITION_CLASS} ${stateClass}`}
    >
      <Avatar initials={initials} />
      <span className="truncate text-small font-semibold">{fullName}</span>
    </Link>
  );
}
