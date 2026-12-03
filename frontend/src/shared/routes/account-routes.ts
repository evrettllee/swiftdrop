import { UI_TEXTS } from '@/shared/config';
import { ROLE, type Role } from '@/shared/session';
import { APP_ROUTES } from './app-routes';

export type AccountSectionRoutes = {
  profileTo: string;
  settingsTo: string;
  notificationsTo: string;
};

export type AccountSectionTab = {
  id: 'profile' | 'settings';
  label: string;
  to: string;
  isActive: boolean;
};

export const ACCOUNT_SECTION_ROUTES: Record<Role, AccountSectionRoutes> = {
  [ROLE.CLIENT]: {
    profileTo: APP_ROUTES.PROFILE,
    settingsTo: APP_ROUTES.SETTINGS,
    notificationsTo: APP_ROUTES.NOTIFICATIONS,
  },
  [ROLE.COURIER]: {
    profileTo: APP_ROUTES.COURIER_PROFILE,
    settingsTo: APP_ROUTES.COURIER_SETTINGS,
    notificationsTo: APP_ROUTES.COURIER_NOTIFICATIONS,
  },
  [ROLE.MANAGER]: {
    profileTo: APP_ROUTES.MANAGER_PROFILE,
    settingsTo: APP_ROUTES.MANAGER_SETTINGS,
    notificationsTo: APP_ROUTES.MANAGER_NOTIFICATIONS,
  },
  [ROLE.ADMIN]: {
    profileTo: APP_ROUTES.ADMIN_PROFILE,
    settingsTo: APP_ROUTES.ADMIN_SETTINGS,
    notificationsTo: APP_ROUTES.ADMIN_NOTIFICATIONS,
  },
};

export function getNotificationsRoute(role: Role): string {
  return ACCOUNT_SECTION_ROUTES[role].notificationsTo;
}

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
