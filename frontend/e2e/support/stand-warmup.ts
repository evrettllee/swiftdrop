import { chromium } from '@playwright/test';
import { AUTH_API_PATHS } from '../../src/shared/api/endpoints/auth';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE, type Role } from '../../src/shared/session/auth-user';
import { stubAppSocket } from './app-socket';

const WARMUP_TIMEOUT_MS = 120_000;

const PAGES_BY_ROLE: [Role, string[]][] = [
  [
    ROLE.CLIENT,
    [
      APP_ROUTES.HOME,
      APP_ROUTES.AUTH,
      APP_ROUTES.FORGOT_PASSWORD,
      APP_ROUTES.TERMS,
      APP_ROUTES.PRIVACY,
      APP_ROUTES.ORDERS,
      APP_ROUTES.ORDER_NEW,
      APP_ROUTES.ADDRESSES,
      APP_ROUTES.SUPPORT,
      '/orders/1',
      APP_ROUTES.NOTIFICATIONS,
      APP_ROUTES.PROFILE,
      APP_ROUTES.SETTINGS,
    ],
  ],
  [
    ROLE.COURIER,
    [
      APP_ROUTES.COURIER_WORK,
      APP_ROUTES.COURIER_HISTORY,
      '/courier/history/1',
      APP_ROUTES.COURIER_REVIEWS,
      APP_ROUTES.COURIER_VEHICLE,
      APP_ROUTES.COURIER_SUPPORT,
      APP_ROUTES.COURIER_NOTIFICATIONS,
      APP_ROUTES.COURIER_PROFILE,
      APP_ROUTES.COURIER_SETTINGS,
    ],
  ],
  [
    ROLE.MANAGER,
    [
      APP_ROUTES.MANAGER_ORDERS,
      '/manager/orders/1',
      APP_ROUTES.MANAGER_MAP,
      APP_ROUTES.MANAGER_SUPPORT,
      APP_ROUTES.MANAGER_ZONES,
      APP_ROUTES.MANAGER_ZONE_NEW,
      APP_ROUTES.MANAGER_ANALYTICS,
      APP_ROUTES.MANAGER_ANALYTICS_COURIERS,
      APP_ROUTES.MANAGER_NOTIFICATIONS,
      APP_ROUTES.MANAGER_PROFILE,
      APP_ROUTES.MANAGER_SETTINGS,
    ],
  ],
  [
    ROLE.ADMIN,
    [
      APP_ROUTES.ADMIN_USERS,
      '/admin/users/1',
      APP_ROUTES.ADMIN_TARIFFS,
      APP_ROUTES.ADMIN_ANALYTICS,
      APP_ROUTES.ADMIN_NOTIFICATIONS,
      APP_ROUTES.ADMIN_PROFILE,
      APP_ROUTES.ADMIN_SETTINGS,
      APP_ROUTES.MANAGER_ORDERS,
    ],
  ],
];

export async function warmUpPages(baseURL: string): Promise<void> {
  const browser = await chromium.launch();

  try {
    for (const [role, paths] of PAGES_BY_ROLE) {
      const page = await browser.newPage({ baseURL });
      await stubAppSocket(page);
      await page.route(new RegExp(`^https?://[^/]+${API_BASE_PATH}/`), (route) =>
        route.fulfill({ status: 404, json: { message: 'Не найдено' } }),
      );
      await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.ME}`, (route) =>
        route.fulfill({
          json: {
            userId: 1,
            firstName: 'Анна',
            lastName: 'Тестова',
            email: 'warmup@swiftdrop.test',
            phone: null,
            role,
            emailVerified: true,
            avatarUrl: null,
          },
        }),
      );

      for (const path of paths) {
        await page.goto(path, { timeout: WARMUP_TIMEOUT_MS });
        await page.waitForLoadState('networkidle', { timeout: WARMUP_TIMEOUT_MS });
      }

      await page.close();
    }
  } finally {
    await browser.close();
  }
}
