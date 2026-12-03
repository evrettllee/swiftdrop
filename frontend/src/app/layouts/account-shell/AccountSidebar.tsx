import { SidebarSimpleIcon, SignOutIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { openLogoutConfirm } from '@/features/session-logout';
import { ICON_SIZE, ICON_WEIGHT, UI_TEXTS } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { useAuthStore } from '@/shared/session';
import { IconButton } from '@/shared/ui/icon-button';
import { Logo } from '@/shared/ui/logo';
import { Tooltip } from '@/shared/ui/tooltip';
import { getNavItemClass, NAV_VARIANT, type NavItem } from './nav-item';
import { NavItemLink } from './NavItemLink';
import { SIDEBAR_TEXTS, useSidebarStore } from './sidebar-store';
import { SidebarUser } from './SidebarUser';

type AccountSidebarProps = {
  homeTo: string;
  navLabel: string;
  items: readonly NavItem[];
  profileTo?: string;
  profileAlsoActiveOn?: readonly string[];
};

type SidebarLogoutButtonProps = {
  collapsed: boolean;
};

function SidebarLogoutButton({ collapsed }: SidebarLogoutButtonProps): ReactNode {
  const variant = collapsed ? NAV_VARIANT.SIDEBAR_COLLAPSED : NAV_VARIANT.SIDEBAR;
  const button = (
    <button
      type="button"
      aria-label={collapsed ? SIDEBAR_TEXTS.SIGN_OUT : undefined}
      onClick={(event) => openLogoutConfirm(event.currentTarget)}
      className={joinClassNames(getNavItemClass(variant, false), collapsed ? '' : 'w-full')}
    >
      <SignOutIcon
        size={ICON_SIZE.LARGE}
        weight={ICON_WEIGHT}
        aria-hidden="true"
        className="shrink-0"
      />
      {collapsed ? null : <span>{SIDEBAR_TEXTS.SIGN_OUT}</span>}
    </button>
  );

  return collapsed ? (
    <Tooltip content={SIDEBAR_TEXTS.SIGN_OUT} className="justify-center">
      {button}
    </Tooltip>
  ) : (
    button
  );
}

export function AccountSidebar({
  homeTo,
  navLabel,
  items,
  profileTo,
  profileAlsoActiveOn,
}: AccountSidebarProps): ReactNode {
  const user = useAuthStore((state) => state.user);
  const isCollapsed = useSidebarStore((state) => state.isCollapsed);
  const toggleCollapsed = useSidebarStore((state) => state.toggleCollapsed);
  const toggleLabel = isCollapsed ? SIDEBAR_TEXTS.EXPAND_MENU : SIDEBAR_TEXTS.COLLAPSE_MENU;
  const itemVariant = isCollapsed ? NAV_VARIANT.SIDEBAR_COLLAPSED : NAV_VARIANT.SIDEBAR;

  return (
    <aside
      data-collapsed={isCollapsed ? 'true' : 'false'}
      className={joinClassNames(
        'sticky top-0 hidden h-dvh shrink-0 flex-col overflow-y-auto bg-surface shadow-lg transition-[width] duration-150 ease-in-out motion-reduce:transition-none lg:flex dark:border-e dark:border-border dark:shadow-none',
        isCollapsed ? 'w-18 items-center gap-4 px-3 py-5' : 'w-60 gap-6 px-4 py-6',
      )}
    >
      <div
        className={
          isCollapsed
            ? 'flex min-h-11 w-full items-center justify-center'
            : 'flex min-h-11 items-center justify-between gap-2'
        }
      >
        {isCollapsed ? null : (
          <Link
            to={homeTo}
            aria-label={UI_TEXTS.LOGO_LABEL}
            className="flex h-11 items-center rounded-sm px-2"
          >
            <Logo />
          </Link>
        )}
        <Tooltip content={toggleLabel}>
          <IconButton
            aria-label={toggleLabel}
            aria-expanded={!isCollapsed}
            onClick={toggleCollapsed}
          >
            <SidebarSimpleIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
          </IconButton>
        </Tooltip>
      </div>
      <nav
        aria-label={navLabel}
        className={isCollapsed ? 'flex w-full flex-col items-center gap-1' : 'flex flex-col gap-1'}
      >
        {items.map((item) => (
          <NavItemLink key={item.to} {...item} variant={itemVariant} />
        ))}
      </nav>
      {user === null ? null : (
        <div
          className={
            isCollapsed
              ? 'mt-auto flex w-full flex-col items-center gap-1 border-t border-border pt-3'
              : 'mt-auto flex w-full flex-col gap-1 border-t border-border pt-3'
          }
        >
          <SidebarLogoutButton collapsed={isCollapsed} />
          {profileTo === undefined ? null : (
            <SidebarUser
              user={user}
              profileTo={profileTo}
              alsoActiveOn={profileAlsoActiveOn}
              collapsed={isCollapsed}
            />
          )}
        </div>
      )}
    </aside>
  );
}
