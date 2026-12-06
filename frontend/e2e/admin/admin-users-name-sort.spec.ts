import { expect, test } from '@playwright/test';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { openAsAdmin } from '../support/admin/admin';

function makeUsers(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    userId: 500 + index,
    firstName: `Имя${String(index + 1).padStart(2, '0')}`,
    lastName: `Тестов${String(index + 1).padStart(2, '0')}`,
    email: `user-${index + 1}@swiftdrop.test`,
    phone: null,
    status: 'active',
    createdAt: new Date(Date.UTC(2026, 10, 12, 12, 0 - index)).toISOString(),
    lastLoginAt: null,
    ordersCount: index,
  }));
}

test('should sort admin users by name asc/desc, persist page size, and clamp out-of-range page', async ({
  page,
}) => {
  await openAsAdmin(page);
  const requests: URLSearchParams[] = [];
  const users = makeUsers(25);

  await page.route(`**${API_BASE_PATH}/admin/users/counts*`, (route) =>
    route.fulfill({ json: { client: 25, courier: 0, manager: 0 } }),
  );
  await page.route(`**${API_BASE_PATH}/admin/users?*`, (route) => {
    const params = new URL(route.request().url()).searchParams;
    requests.push(params);
    const p = Number(params.get('page') ?? '1');
    const limit = Number(params.get('limit') ?? '20');
    const sorted = params.get('sort') === 'name_desc' ? [...users].reverse() : users;
    return route.fulfill({
      json: {
        items: sorted.slice((p - 1) * limit, p * limit),
        total: users.length,
        page: p,
        limit,
        until: 525,
      },
    });
  });

  await page.goto(`${APP_ROUTES.ADMIN_USERS}?page=9`);
  await expect(page).toHaveURL(/page=2/);

  await page.getByRole('button', { name: 'Пользователь' }).click();
  await expect(page).toHaveURL(/sort=name/);
  await page.getByRole('button', { name: 'Пользователь' }).click();
  await expect(page).toHaveURL(/sort=name_desc/);
  await expect.poll(() => requests.at(-1)?.get('sort')).toBe('name_desc');

  await page.getByRole('combobox', { name: 'Показывать по' }).selectOption('50');
  await expect(page).toHaveURL(/limit=50/);
  await expect(page.getByText('1–25 из 25')).toBeVisible();
});
