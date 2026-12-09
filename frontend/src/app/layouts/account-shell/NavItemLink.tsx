import type { ReactNode } from 'react';
import { Link, matchPath, useLocation } from 'react-router';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { COUNT_BADGE_PLACEMENT, CountBadge } from '@/shared/ui/badge';
import { Tooltip } from '@/shared/ui/tooltip';
import {
  getNavItemClass,
  NAV_BADGE_VARIANT,
  NAV_VARIANT,
  type NavBadgeVariant,
  type NavItem,
  type NavVariant,
} from './nav-item';

type NavItemLinkProps = NavItem & {
  variant: NavVariant;
  onClick?: () => void;
};

const DOT_ICON_CLASS =
  'pointer-events-none absolute -end-0.5 -top-0.5 size-2 rounded-full bg-primary ring-2 ring-surface';
const DOT_INLINE_CLASS = 'ms-auto size-2 shrink-0 rounded-full bg-primary';

function renderIconIndicator(
  hasBadge: boolean,
  isExpandedSidebar: boolean,
  badgeVariant: NavBadgeVariant,
  count: number,
): ReactNode {
  if (!hasBadge || isExpandedSidebar) {
    return null;
  }

  if (badgeVariant === NAV_BADGE_VARIANT.DOT) {
    return <span aria-hidden="true" data-unread-dot="" className={DOT_ICON_CLASS} />;
  }

  return <CountBadge count={count} placement={COUNT_BADGE_PLACEMENT.ICON} />;
}

function renderInlineIndicator(
  hasBadge: boolean,
  isExpandedSidebar: boolean,
  badgeVariant: NavBadgeVariant,
  count: number,
): ReactNode {
  if (!hasBadge || !isExpandedSidebar) {
    return null;
  }

  if (badgeVariant === NAV_BADGE_VARIANT.DOT) {
    return <span aria-hidden="true" data-unread-dot="" className={DOT_INLINE_CLASS} />;
  }

  return <CountBadge count={count} placement={COUNT_BADGE_PLACEMENT.INLINE} />;
}

export function NavItemLink({
  to,
  label,
  icon: ItemIcon,
  isExact,
  alsoActiveOn = [],
  badge,
  badgeVariant = NAV_BADGE_VARIANT.COUNT,
  variant,
  onClick,
}: NavItemLinkProps): ReactNode {
  const { pathname } = useLocation();
  const isCurrent =
    matchPath({ path: to, end: isExact }, pathname) !== null ||
    alsoActiveOn.some((path) => matchPath(path, pathname) !== null);
  const count = badge?.count ?? 0;
  const hasBadge = badge !== undefined && count > 0;
  const isExpandedSidebar = variant === NAV_VARIANT.SIDEBAR;
  const isCollapsedSidebar = variant === NAV_VARIANT.SIDEBAR_COLLAPSED;
  const ariaLabel = hasBadge ? `${label}, ${badge.label}` : isCollapsedSidebar ? label : undefined;

  const link = (
    <Link
      to={to}
      aria-current={isCurrent ? 'page' : undefined}
      aria-label={ariaLabel}
      onClick={onClick}
      className={getNavItemClass(variant, isCurrent)}
    >
      <span className="relative flex shrink-0">
        <ItemIcon size={ICON_SIZE.LARGE} weight={ICON_WEIGHT} aria-hidden="true" />
        {renderIconIndicator(hasBadge, isExpandedSidebar, badgeVariant, count)}
      </span>
      {isCollapsedSidebar ? null : label}
      {renderInlineIndicator(hasBadge, isExpandedSidebar, badgeVariant, count)}
    </Link>
  );

  if (isCollapsedSidebar) {
    return (
      <Tooltip content={label} className="justify-center">
        {link}
      </Tooltip>
    );
  }

  return link;
}
