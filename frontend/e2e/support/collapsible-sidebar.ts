import { expect, type Page } from '@playwright/test';
import { COURIERS_API_PATHS } from '../../src/shared/api/endpoints/courier';
import { COURIER_OFFERS_API_PATHS } from '../../src/shared/api/endpoints/courier-offer';
import { COURIER_ORDERS_API_PATHS } from '../../src/shared/api/endpoints/courier-order';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE, type Role } from '../../src/shared/session/auth-user';
import { openAsAdmin } from './admin/admin';
import { stubAppSocket } from './app-socket';
import { stubMapbox } from './mapbox';
import { openAsManager } from './manager/manager';
import { stubSession } from './stub-session';

export type RoleCase = {
  role: Role;
  startUrl: string;
  nextUrl: string;
  navLabel: string;
  firstItemLabel: string;
  tooltipLabel: string;
  profileUrl: string;
  forbiddenRoleText: string;
};

export const ROLE_CASES: readonly RoleCase[] = [
  {
    role: ROLE.CLIENT,
    startUrl: APP_ROUTES.ORDERS,
    nextUrl: APP_ROUTES.ADDRESSES,
    navLabel: 'Личный кабинет',
    firstItemLabel: 'Заказы',
    tooltipLabel: 'Адреса',
    profileUrl: APP_ROUTES.PROFILE,
    forbiddenRoleText: 'Клиент',
  },
  {
    role: ROLE.COURIER,
    startUrl: APP_ROUTES.COURIER_WORK,
    nextUrl: APP_ROUTES.COURIER_HISTORY,
    navLabel: 'Основная навигация',
    firstItemLabel: 'Работа',
    tooltipLabel: 'История',
    profileUrl: APP_ROUTES.COURIER_PROFILE,
    forbiddenRoleText: 'Курьер',
  },
  {
    role: ROLE.MANAGER,
    startUrl: APP_ROUTES.MANAGER_MAP,
    nextUrl: APP_ROUTES.MANAGER_ZONES,
    navLabel: 'Меню менеджера',
    firstItemLabel: 'Карта курьеров',
    tooltipLabel: 'Зоны',
    profileUrl: APP_ROUTES.MANAGER_PROFILE,
    forbiddenRoleText: 'Менеджер',
  },
  {
    role: ROLE.ADMIN,
    startUrl: APP_ROUTES.ADMIN_USERS,
    nextUrl: APP_ROUTES.ADMIN_TARIFFS,
    navLabel: 'Меню администратора',
    firstItemLabel: 'Пользователи',
    tooltipLabel: 'Тарифы',
    profileUrl: APP_ROUTES.ADMIN_PROFILE,
    forbiddenRoleText: 'Администратор',
  },
];

export async function openRoleCabinet(page: Page, role: Role): Promise<void> {
  await stubMapbox(page);
  if (role === ROLE.ADMIN) {
    await openAsAdmin(page);
    return;
  }
  if (role === ROLE.MANAGER) {
    await openAsManager(page);
    return;
  }
  await stubSession(page, role);
  await stubAppSocket(page);
  await page.route(/\/api\/orders(\?.*)?$/, (route) =>
    route.fulfill({ json: { items: [], nextCursor: null, total: 0 } }),
  );
  await page.route(/\/api\/support\/tickets(\/counts)?(\?.*)?$/, (route) =>
    route.fulfill({ json: { items: [], nextCursor: null, open: 0, closed: 0 } }),
  );
  if (role === ROLE.CLIENT) {
    await page.route(/\/api\/addresses(\?.*)?$/, (route) => route.fulfill({ json: [] }));
  }
  if (role === ROLE.COURIER) {
    await page.route(`**${API_BASE_PATH}${COURIERS_API_PATHS.ME}`, (route) =>
      route.fulfill({
        json: {
          isAvailable: false,
          vehicle: { type: 'bicycle', brand: null, model: null, licensePlate: null },
          activeOrderId: null,
        },
      }),
    );
    await page.route(`**${API_BASE_PATH}${COURIERS_API_PATHS.STATS_TODAY}`, (route) =>
      route.fulfill({
        json: {
          delivered: 0,
          distanceKm: 0,
          offersReceived: 0,
          offersAccepted: 0,
          rating: null,
        },
      }),
    );
    await page.route(`**${API_BASE_PATH}${COURIER_OFFERS_API_PATHS.CURRENT}`, (route) =>
      route.fulfill({ json: { offer: null } }),
    );
    await page.route(`**${API_BASE_PATH}${COURIER_ORDERS_API_PATHS.CURRENT}`, (route) =>
      route.fulfill({ json: { order: null } }),
    );
    await page.route(`**${API_BASE_PATH}${COURIER_ORDERS_API_PATHS.HISTORY}**`, (route) =>
      route.fulfill({ json: { items: [], nextCursor: null } }),
    );
  }
}

export async function expectSidebarWidth(page: Page, expectedPx: number): Promise<void> {
  const sidebar = page.locator('aside');
  await expect(sidebar).toBeVisible();
  await expect
    .poll(async () => {
      const box = await sidebar.boundingBox();
      return box === null ? 0 : Math.round(box.width);
    })
    .toBe(expectedPx);
}

export async function expectNoOverflow(page: Page, viewportWidth: number): Promise<void> {
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(viewportWidth);
}
