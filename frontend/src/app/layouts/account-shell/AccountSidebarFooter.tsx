import { GearIcon, SignOutIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { openLogoutConfirm } from '@/features/session-logout';
import { ICON_SIZE, ICON_WEIGHT, UI_TEXTS } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { useAuthStore } from '@/shared/session';
import { Tooltip } from '@/shared/ui/tooltip';
import { getNavItemClass, NAV_VARIANT } from './nav-item';
import { NavItemLink } from './NavItemLink';
import { SIDEBAR_TEXTS } from './sidebar-store';
import { SidebarUser } from './SidebarUser';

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

export type AccountSidebarFooterProps = {
  collapsed: boolean;
  itemVariant: typeof NAV_VARIANT.SIDEBAR | typeof NAV_VARIANT.SIDEBAR_COLLAPSED;
  settingsTo?: string;
  profileTo?: string;
  profileAlsoActiveOn?: readonly string[];
  profileMeta?: ReactNode;
};

export function AccountSidebarFooter({
  collapsed,
  itemVariant,
  settingsTo,
  profileTo,
  profileAlsoActiveOn,
  profileMeta,
}: AccountSidebarFooterProps): ReactNode {
  const user = useAuthStore((state) => state.user);
  if (user === null) {
    return null;
  }

  return (
    <div
      className={
        collapsed
          ? 'mt-auto flex w-full flex-col items-center gap-1 border-t border-border pt-3'
          : 'mt-auto flex w-full flex-col gap-1 border-t border-border pt-3'
      }
    >
      {settingsTo === undefined ? null : (
        <NavItemLink
          to={settingsTo}
          label={UI_TEXTS.SETTINGS}
          icon={GearIcon}
          isExact
          variant={itemVariant}
        />
      )}
      <SidebarLogoutButton collapsed={collapsed} />
      {profileTo === undefined ? null : (
        <SidebarUser
          user={user}
          profileTo={profileTo}
          alsoActiveOn={profileAlsoActiveOn}
          meta={profileMeta}
          collapsed={collapsed}
        />
      )}
    </div>
  );
}
