import { expect, test } from '@playwright/test';
import { NOTIFICATIONS_API_PATHS } from '../../src/shared/api/endpoints/notification';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { closedTickets } from '../support/author-support-fixtures';
import { stubAuthorSupport } from '../support/author-support';
import {
  makeRawNotification,
  ROLE_NOTIFICATIONS_ROUTES,
  setupNotificationsStub,
} from '../support/notifications';

function manyNotifications(count: number) {
  return Array.from({ length: count }, (_, index) =>
    makeRawNotification(500 - index, {
      title: `Уведомление ${index + 1}`,
      isRead: false,
      createdAt: new Date(Date.UTC(2026, 10, 12, 12, 0 - index)).toISOString(),
    }),
  );
}

const SECOND_USER_ME = {
  userId: 990008,
  firstName: 'Иван',
  lastName: 'Курьеров',
  email: 'courier-pref@example.com',
  phone: null,
  role: ROLE.COURIER,
  avatarUrl: null,
  emailVerified: true,
  hasPassword: true,
  oauthProviders: [],
  pendingEmailChange: null,
  createdAt: '2026-10-01T10:00:00.000Z',
  lastLoginAt: null,
};

test('should persist notification batch size per user and keep separate preference per role', async ({
  page,
}) => {
  const seenLimits: string[] = [];
  await setupNotificationsStub(page, ROLE.CLIENT, manyNotifications(25));
  await page.route(`**${API_BASE_PATH}${NOTIFICATIONS_API_PATHS.ROOT}*`, (route) => {
    const limit = new URL(route.request().url()).searchParams.get('limit') ?? '';
    if (limit !== '5') seenLimits.push(limit);
    return route.fallback();
  });

  await page.goto(ROLE_NOTIFICATIONS_ROUTES[ROLE.CLIENT]);
  await expect(page.getByText('Показано 20 из 25')).toBeVisible();
  await page.getByRole('combobox', { name: 'Показывать по' }).selectOption('50');
  await expect(page.getByText('Показано 25 из 25')).toBeVisible();
  expect(seenLimits.at(-1)).toBe('50');

  await page.reload();
  await expect(page.getByText('Показано 25 из 25')).toBeVisible();

  await setupNotificationsStub(page, ROLE.COURIER, manyNotifications(25));
  await page.route(`**${API_BASE_PATH}/auth/me`, (route) => route.fulfill({ json: SECOND_USER_ME }));
  await page.goto(ROLE_NOTIFICATIONS_ROUTES[ROLE.COURIER]);
  await expect(page.getByText('Показано 20 из 25')).toBeVisible();
});

test('should sort author support tickets and persist batch size across reload', async ({
  page,
}) => {
  const stub = await stubAuthorSupport(page, ROLE.CLIENT);
  stub.tickets = closedTickets(25, 300);
  await page.goto(`${APP_ROUTES.SUPPORT}?status=closed`);

  await expect(page.getByText('Показано 20 из 25')).toBeVisible();
  await page.getByRole('combobox', { name: 'Сортировка' }).selectOption('createdAt:asc');
  await expect(page).toHaveURL(/sort=createdAt%3Aasc/);
  await expect.poll(() => stub.listRequests.at(-1)?.get('sort')).toBe('createdAt:asc');

  await page.getByRole('combobox', { name: 'Показывать по' }).selectOption('50');
  await expect(page.getByText('Показано 25 из 25')).toBeVisible();
  await expect.poll(() => stub.listRequests.at(-1)?.get('limit')).toBe('50');

  await page.reload();
  await expect(page.getByText('Показано 25 из 25')).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Сортировка' })).toHaveValue('createdAt:asc');
});
