import { expect, test } from '@playwright/test';
import { openAsAdmin } from '../support/admin/admin';

function buildAdminUserCardPayload(userId: number, avatarUrl: string | null) {
  return {
    userId,
    role: 'courier',
    status: 'active',
    firstName: 'Иван',
    lastName: 'Петров',
    email: 'ivan.petrov@swiftdrop.test',
    phone: '+375291204567',
    avatarUrl,
    createdAt: '2026-10-05T13:40:00.000Z',
    lastLoginAt: null,
    login: { password: true, google: false, yandex: false },
    block: null,
    invite: null,
    deletion: null,
    courier: {
      vehicleType: 'bicycle',
      deliveredCount: 148,
      cancelledCount: 3,
      isAvailable: false,
      activeOrderId: null,
      ratingAverage: null,
      ratingCount: 0,
    },
    orders: { total: 151, delivered: 148, cancelled: 3, recent: [] },
    history: [],
  };
}

test('should display user avatar in admin user card and fall back to initials on missing or broken image', async ({
  page,
}) => {
  await openAsAdmin(page);
  const avatarDataUri =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

  await page.route('**/api/admin/users/42', (route) =>
    route.fulfill({ json: buildAdminUserCardPayload(42, avatarDataUri) }),
  );

  await page.goto('/admin/users/42');
  const avatarImg = page.locator('header img');
  await expect(avatarImg).toBeVisible();
  await expect(avatarImg).toHaveAttribute('src', avatarDataUri);

  await page.route('**/api/admin/users/43', (route) =>
    route.fulfill({ json: buildAdminUserCardPayload(43, '/api/admin/users/43/avatar?v=missing') }),
  );
  await page.route('**/api/admin/users/43/avatar?*', (route) => route.fulfill({ status: 404 }));

  await page.goto('/admin/users/43');
  await expect(page.locator('header img')).toHaveCount(0);
  await expect(page.locator('header').getByText('ИП')).toBeVisible();
});
