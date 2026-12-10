import { type ReactNode, Suspense } from 'react';
import { Outlet, useSearchParams } from 'react-router';
import {
  DesktopNotificationBar,
  MobileNotificationBell,
  useNotificationSync,
} from '@/features/notification-center';
import { LogoutConfirmDialog } from '@/features/session-logout';
import { MAIN_CONTENT_ID } from '@/shared/config';
import { isChatOpenIn } from '@/shared/routes';
import { ContentLoader } from '@/shared/ui/page-loader';
import { SkipLink } from '@/shared/ui/skip-link';
import { AccountBottomNav } from './AccountBottomNav';
import { AccountMobileHeader } from './AccountMobileHeader';
import { AccountSidebar } from './AccountSidebar';
import type { NavItem } from './nav-item';

type AccountShellProps = {
  homeTo: string;
  navLabel: string;
  navItems: readonly NavItem[];
  bottomNavItems?: readonly NavItem[];
  bottomNavEnd?: ReactNode;
  notificationsTo?: string;
  settingsTo?: string;
  profileTo?: string;
  profileAlsoActiveOn?: readonly string[];
  profileMeta?: ReactNode;
  headerEnd?: ReactNode;
  contentStart?: ReactNode;
};

function renderMobileEnd(headerEnd: ReactNode, notificationsTo?: string): ReactNode {
  if (headerEnd === undefined && notificationsTo === undefined) {
    return undefined;
  }

  return (
    <div className="flex min-w-0 items-center gap-1 min-[360px]:gap-2">
      {headerEnd}
      {notificationsTo === undefined ? null : <MobileNotificationBell to={notificationsTo} />}
    </div>
  );
}

export function AccountShell({
  homeTo,
  navLabel,
  navItems,
  bottomNavItems = navItems,
  bottomNavEnd,
  notificationsTo,
  settingsTo,
  profileTo,
  profileAlsoActiveOn,
  profileMeta,
  headerEnd,
  contentStart,
}: AccountShellProps) {
  useNotificationSync();
  const [searchParams] = useSearchParams();
  const isChatOpen = isChatOpenIn(searchParams);

  return (
    <div className="flex min-h-dvh">
      <SkipLink />
      <AccountSidebar
        homeTo={homeTo}
        navLabel={navLabel}
        items={navItems}
        notificationsTo={notificationsTo}
        settingsTo={settingsTo}
        profileTo={profileTo}
        profileAlsoActiveOn={profileAlsoActiveOn}
        profileMeta={profileMeta}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <AccountMobileHeader
          homeTo={homeTo}
          end={isChatOpen ? undefined : renderMobileEnd(headerEnd, notificationsTo)}
        />
        {notificationsTo === undefined ? null : (
          <DesktopNotificationBar notificationsTo={notificationsTo} />
        )}
        {/* A column, so that a loader of a page can fill the space between the header and the
            bottom navigation (flex-1) and stand in its center. */}
        <main
          id={MAIN_CONTENT_ID}
          className="flex min-w-0 flex-1 flex-col px-4 pt-4 pb-24 lg:p-8 min-[80rem]:p-12 has-[[data-floating-prompt=true]]:pb-64 has-[[data-floating-prompt=true]]:lg:pb-56 has-[[data-floating-prompt=true]]:min-[80rem]:pb-56"
        >
          {contentStart}
          <Suspense fallback={<ContentLoader />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      {isChatOpen ? null : (
        <AccountBottomNav label={navLabel} items={bottomNavItems} end={bottomNavEnd} />
      )}
      <LogoutConfirmDialog />
    </div>
  );
}
