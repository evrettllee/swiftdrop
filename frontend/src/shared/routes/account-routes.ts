import { UI_TEXTS } from '@/shared/config';
import { ROLE, type Role } from '@/shared/session';
import { APP_ROUTES } from './app-routes';

export type AccountSectionRoutes = {
  profileTo: string;
  settingsTo: string;
};

export type AccountSectionTab = {
  id: 'profile' | 'settings';
  label: string;
  to: string;
  isActive: boolean;
};

export const ACCOUNT_SECTION_ROUTES: Record<Role, AccountSectionRoutes> = {
  [ROLE.CLIENT]: { profileTo: APP_ROUTES.PROFILE, settingsTo: APP_ROUTES.SETTINGS },
  [ROLE.COURIER]: {
    profileTo: APP_ROUTES.COURIER_PROFILE,
    settingsTo: APP_ROUTES.COURIER_SETTINGS,
  },
  [ROLE.MANAGER]: {
    profileTo: APP_ROUTES.MANAGER_PROFILE,
    settingsTo: APP_ROUTES.MANAGER_SETTINGS,
  },
  [ROLE.ADMIN]: { profileTo: APP_ROUTES.ADMIN_PROFILE, settingsTo: APP_ROUTES.ADMIN_SETTINGS },
};

export function buildAccountSectionTabs(
  role: Role,
  active: 'profile' | 'settings',
): AccountSectionTab[] {
  const routes = ACCOUNT_SECTION_ROUTES[role];

  return [
    {
      id: 'profile',
      label: UI_TEXTS.PROFILE,
      to: routes.profileTo,
      isActive: active === 'profile',
    },
    {
      id: 'settings',
      label: UI_TEXTS.SETTINGS,
      to: routes.settingsTo,
      isActive: active === 'settings',
    },
  ];
}
