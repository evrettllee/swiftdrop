import { BellIcon, SidebarSimpleIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { NOTIFICATION_TEXTS, useNotificationStore } from '@/entities/notification';
import { ICON_SIZE, ICON_WEIGHT, UI_TEXTS } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { IconButton } from '@/shared/ui/icon-button';
import { Logo } from '@/shared/ui/logo';
import { Tooltip } from '@/shared/ui/tooltip';
import { AccountSidebarFooter } from './AccountSidebarFooter';
import { NAV_BADGE_VARIANT, NAV_VARIANT, type NavItem } from './nav-item';
import { NavItemLink } from './NavItemLink';
import { SIDEBAR_TEXTS, useSidebarStore } from './sidebar-store';

type SidebarHeaderProps = {
  homeTo: string;
  isCollapsed: boolean;
  onToggle: () => void;
};

function SidebarHeader({ homeTo, isCollapsed, onToggle }: SidebarHeaderProps): ReactNode {
  const toggleLabel = isCollapsed ? SIDEBAR_TEXTS.EXPAND_MENU : SIDEBAR_TEXTS.COLLAPSE_MENU;

  return (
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
        <IconButton aria-label={toggleLabel} aria-expanded={!isCollapsed} onClick={onToggle}>
          <SidebarSimpleIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
        </IconButton>
      </Tooltip>
    </div>
  );
}

type AccountSidebarProps = {
  homeTo: string;
  navLabel: string;
  items: readonly NavItem[];
  notificationsTo?: string;
  settingsTo?: string;
  profileTo?: string;
  profileAlsoActiveOn?: readonly string[];
  profileMeta?: ReactNode;
};

export function AccountSidebar({
  homeTo,
  navLabel,
  items,
  notificationsTo,
  settingsTo,
  profileTo,
  profileAlsoActiveOn,
  profileMeta,
}: AccountSidebarProps): ReactNode {
  const isCollapsed = useSidebarStore((state) => state.isCollapsed);
  const toggleCollapsed = useSidebarStore((state) => state.toggleCollapsed);
  const unreadCount = useNotificationStore((state) => state.unreadCount ?? 0);
  const itemVariant = isCollapsed ? NAV_VARIANT.SIDEBAR_COLLAPSED : NAV_VARIANT.SIDEBAR;

  return (
    <aside
      data-collapsed={isCollapsed ? 'true' : 'false'}
      className={joinClassNames(
        'sticky top-0 hidden h-dvh shrink-0 flex-col overflow-y-auto bg-surface shadow-lg transition-[width] duration-150 ease-in-out motion-reduce:transition-none lg:flex dark:border-e dark:border-border dark:shadow-none',
        isCollapsed ? 'w-18 items-center gap-4 px-3 py-5' : 'w-60 gap-6 px-4 py-6',
      )}
    >
      <SidebarHeader homeTo={homeTo} isCollapsed={isCollapsed} onToggle={toggleCollapsed} />
      <nav
        aria-label={navLabel}
        className={isCollapsed ? 'flex w-full flex-col items-center gap-1' : 'flex flex-col gap-1'}
      >
        {items.map((item) => (
          <NavItemLink key={item.to} {...item} variant={itemVariant} />
        ))}
        {notificationsTo === undefined ? null : (
          <NavItemLink
            to={notificationsTo}
            label={UI_TEXTS.NOTIFICATIONS}
            icon={BellIcon}
            isExact
            badge={
              unreadCount > 0
                ? {
                    count: unreadCount,
                    label: NOTIFICATION_TEXTS.formatUnreadBadgeLabel(unreadCount),
                  }
                : undefined
            }
            badgeVariant={NAV_BADGE_VARIANT.DOT}
            variant={itemVariant}
          />
        )}
      </nav>
      <AccountSidebarFooter
        collapsed={isCollapsed}
        itemVariant={itemVariant}
        settingsTo={settingsTo}
        profileTo={profileTo}
        profileAlsoActiveOn={profileAlsoActiveOn}
        profileMeta={profileMeta}
      />
    </aside>
  );
}
