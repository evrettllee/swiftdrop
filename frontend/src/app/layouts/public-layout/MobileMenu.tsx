import { CaretRightIcon } from '@phosphor-icons/react';
import { Link } from 'react-router';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { getLandingSectionPath } from '@/shared/routes';
import { AuthActions } from './AuthActions';
import { PUBLIC_CHROME_TEXTS, PUBLIC_MOBILE_MENU_ID, PUBLIC_NAV_ITEMS } from './navigation';

type MobileMenuProps = {
  onNavigate: () => void;
};

export function MobileMenu({ onNavigate }: MobileMenuProps) {
  return (
    <nav
      id={PUBLIC_MOBILE_MENU_ID}
      aria-label={PUBLIC_CHROME_TEXTS.NAV_LABEL}
      className="absolute inset-x-0 top-full flex flex-col gap-6 border-b border-border bg-surface px-4 pb-6 pt-2 shadow-lg lg:hidden"
    >
      <div className="flex flex-col">
        {PUBLIC_NAV_ITEMS.map((item) => (
          <Link
            key={item.id}
            to={getLandingSectionPath(item.id)}
            onClick={onNavigate}
            className="flex min-h-14 items-center justify-between border-b border-border text-heading-sm font-semibold"
          >
            {item.label}
            <CaretRightIcon
              size={ICON_SIZE.MEDIUM}
              weight={ICON_WEIGHT}
              aria-hidden="true"
              className="text-fg-muted"
            />
          </Link>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <AuthActions stacked />
      </div>
    </nav>
  );
}
