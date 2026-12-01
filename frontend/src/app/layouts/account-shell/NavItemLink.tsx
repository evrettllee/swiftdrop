import type { ReactNode } from 'react';
import { Link, matchPath, useLocation } from 'react-router';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { COUNT_BADGE_PLACEMENT, CountBadge } from '@/shared/ui/badge';
import { Tooltip } from '@/shared/ui/tooltip';
import { getNavItemClass, NAV_VARIANT, type NavItem, type NavVariant } from './nav-item';

type NavItemLinkProps = NavItem & {
  variant: NavVariant;
  onClick?: () => void;
};

export function NavItemLink({
  to,
  label,
  icon: ItemIcon,
  isExact,
  alsoActiveOn = [],
  badge,
  variant,
  onClick,
}: NavItemLinkProps): ReactNode {
  const { pathname } = useLocation();
  const isCurrent =
    matchPath({ path: to, end: isExact }, pathname) !== null ||
    alsoActiveOn.some((path) => matchPath(path, pathname) !== null);
  const hasBadge = badge !== undefined && badge.count > 0;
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
        {hasBadge && !isExpandedSidebar ? (
          <CountBadge count={badge.count} placement={COUNT_BADGE_PLACEMENT.ICON} />
        ) : null}
      </span>
      {isCollapsedSidebar ? null : label}
      {hasBadge && isExpandedSidebar ? (
        <CountBadge count={badge.count} placement={COUNT_BADGE_PLACEMENT.INLINE} />
      ) : null}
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
