import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { useOrderLink } from '@/features/order-draft';
import { PUBLIC_CONTAINER_CLASS, UI_TEXTS } from '@/shared/config';
import { APP_ROUTES, getLandingSectionPath } from '@/shared/routes';
import { Logo } from '@/shared/ui/logo';
import { PUBLIC_CHROME_TEXTS, PUBLIC_FOOTER_GROUPS } from './navigation';

const LINK_CLASS = 'text-fg-secondary transition-colors duration-150 hover:text-fg';
const HIDDEN_ON_MOBILE_CLASS = 'hidden lg:block';
const CURRENT_YEAR = new Date().getFullYear();

export function PublicFooter() {
  const orderLink = useOrderLink();
  const { pathname } = useLocation();

  function handleLogoClick(): void {
    if (pathname === APP_ROUTES.HOME) {
      window.scrollTo({ top: 0 });
    }
  }

  return (
    <footer className="border-t border-border bg-surface">
      <div
        className={`${PUBLIC_CONTAINER_CLASS} flex flex-col gap-6 py-8 text-small lg:gap-12 lg:pt-12 lg:pb-8`}
      >
        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-12 lg:gap-x-6">
          <div className="flex flex-col gap-6 lg:col-span-5 lg:gap-4">
            <Link
              to={APP_ROUTES.HOME}
              onClick={handleLogoClick}
              aria-label={UI_TEXTS.LOGO_LABEL}
              className="self-start rounded-sm"
            >
              <Logo />
            </Link>
            <p className="max-w-80 text-fg-secondary">{PUBLIC_CHROME_TEXTS.FOOTER_TAGLINE}</p>
          </div>
          <div className="flex flex-col gap-4 lg:contents">
            {PUBLIC_FOOTER_GROUPS.map((group, index) => (
              <div
                key={group.title}
                className={`contents lg:col-span-2 lg:flex lg:flex-col lg:gap-4 ${index === 0 ? 'lg:col-start-7' : ''}`}
              >
                <p className="hidden font-semibold lg:block">{group.title}</p>
                {group.links.map((link) => {
                  const className = link.showOnMobile
                    ? LINK_CLASS
                    : `${HIDDEN_ON_MOBILE_CLASS} ${LINK_CLASS}`;
                  let item: ReactNode;

                  if (link.startsOrder === true) {
                    item = (
                      <Link
                        key={link.label}
                        to={orderLink.to}
                        onClick={() => orderLink.startOrder()}
                        className={className}
                      >
                        {link.label}
                      </Link>
                    );
                  } else if (link.anchor === undefined) {
                    item = (
                      <Link key={link.label} to={link.route} className={className}>
                        {link.label}
                      </Link>
                    );
                  } else {
                    item = (
                      <Link
                        key={link.label}
                        to={getLandingSectionPath(link.anchor)}
                        className={className}
                      >
                        {link.label}
                      </Link>
                    );
                  }

                  return item;
                })}
              </div>
            ))}
          </div>
        </div>
        <p className="text-fg-secondary">
          {PUBLIC_CHROME_TEXTS.COPYRIGHT_SIGN} {CURRENT_YEAR} {PUBLIC_CHROME_TEXTS.COPYRIGHT_OWNER}
        </p>
      </div>
    </footer>
  );
}
