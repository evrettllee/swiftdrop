import { ListIcon, XIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import {
  COLOR_TRANSITION_CLASS,
  ICON_SIZE,
  ICON_WEIGHT,
  PUBLIC_CONTAINER_CLASS,
  PUBLIC_HEADER_HEIGHT_CLASS,
  UI_TEXTS,
} from '@/shared/config';
import { subscribeToMediaQuery, useEscapeKey } from '@/shared/lib/dom';
import { APP_ROUTES, getLandingSectionPath } from '@/shared/routes';
import { IconButton } from '@/shared/ui/icon-button';
import { Logo } from '@/shared/ui/logo';
import { ThemeToggle } from '@/shared/ui/theme-toggle';
import { AuthActions } from './AuthActions';
import { MobileMenu } from './MobileMenu';
import {
  PUBLIC_CHROME_TEXTS,
  PUBLIC_DESKTOP_MEDIA_QUERY,
  PUBLIC_MOBILE_MENU_ID,
  PUBLIC_NAV_ITEMS,
} from './navigation';

export function PublicHeader() {
  const [openedLocation, setOpenedLocation] = useState<string | null>(null);
  const { pathname, hash } = useLocation();
  const currentLocation = `${pathname}${hash}`;
  const isMenuOpen = openedLocation === currentLocation;
  const closeMenu = () => setOpenedLocation(null);

  useEffect(
    () =>
      subscribeToMediaQuery(PUBLIC_DESKTOP_MEDIA_QUERY, (isDesktop) => {
        if (isDesktop) {
          setOpenedLocation(null);
        }
      }),
    [],
  );

  useEscapeKey(closeMenu, isMenuOpen);

  const MenuIcon = isMenuOpen ? XIcon : ListIcon;
  const menuLabel = isMenuOpen ? PUBLIC_CHROME_TEXTS.CLOSE_MENU : PUBLIC_CHROME_TEXTS.OPEN_MENU;

  function handleLogoClick(): void {
    if (pathname === APP_ROUTES.HOME) {
      window.scrollTo({ top: 0 });
    }
  }

  return (
    <>
      {isMenuOpen ? (
        <div
          aria-hidden="true"
          onClick={closeMenu}
          className="fixed inset-0 z-10 cursor-default bg-scrim lg:hidden"
        />
      ) : null}
      <header className="sticky top-0 z-20 border-b border-border bg-surface">
        <div
          className={`${PUBLIC_CONTAINER_CLASS} ${PUBLIC_HEADER_HEIGHT_CLASS} flex items-center gap-8`}
        >
          <Link
            to={APP_ROUTES.HOME}
            onClick={handleLogoClick}
            aria-label={UI_TEXTS.LOGO_LABEL}
            className="shrink-0 rounded-sm"
          >
            <Logo />
          </Link>
          <nav
            aria-label={PUBLIC_CHROME_TEXTS.NAV_LABEL}
            className="hidden min-w-0 flex-1 items-center justify-center gap-2 lg:flex"
          >
            {PUBLIC_NAV_ITEMS.map((item) => (
              <Link
                key={item.id}
                to={getLandingSectionPath(item.id)}
                className={`rounded-md px-2 py-2.5 text-body whitespace-nowrap text-fg hover:bg-selected active:bg-border ${COLOR_TRANSITION_CLASS}`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="ms-auto flex shrink-0 items-center gap-2">
            <ThemeToggle />
            <div className="hidden items-center gap-2 lg:flex">
              <AuthActions />
            </div>
            <IconButton
              onClick={() => setOpenedLocation(isMenuOpen ? null : currentLocation)}
              aria-label={menuLabel}
              aria-expanded={isMenuOpen}
              aria-controls={isMenuOpen ? PUBLIC_MOBILE_MENU_ID : undefined}
              className="lg:hidden"
            >
              <MenuIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
            </IconButton>
          </div>
        </div>
        {isMenuOpen ? <MobileMenu onNavigate={closeMenu} /> : null}
      </header>
    </>
  );
}
