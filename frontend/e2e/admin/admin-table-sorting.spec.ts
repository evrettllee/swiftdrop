import { expect, test } from '@playwright/test';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { openAsAdmin } from '../support/admin/admin';
import { awaitingOrder, MANAGER_ORDER_ID, stubManagerOrder } from '../support/manager/manager-order';

test('should sort admin users by all column headers and reset invalid sort on tab change', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openAsAdmin(page);
  const requests: URLSearchParams[] = [];

  await page.route(`**${API_BASE_PATH}/admin/users/counts*`, (route) =>
    route.fulfill({ json: { client: 1, courier: 1, manager: 1 } }),
  );
  await page.route(`**${API_BASE_PATH}/admin/users?*`, (route) => {
    const params = new URL(route.request().url()).searchParams;
    requests.push(params);
    const role = params.get('role') ?? 'client';
    return route.fulfill({
      json: {
        items: [
          {
            userId: role === 'courier' ? 2 : 1,
            firstName: 'Анна',
            lastName: 'Тест',
            email: `${role}@swiftdrop.test`,
            phone: '+375291000001',
            status: 'active',
            createdAt: '2026-12-01T10:00:00.000Z',
            lastLoginAt: null,
            ...(role === 'courier'
              ? { vehicleType: 'car', deliveredCount: 5 }
              : role === 'client'
                ? { ordersCount: 3 }
                : {}),
          },
        ],
        total: 1,
        page: 1,
        limit: 20,
        until: 10,
      },
    });
  });

  await page.goto(`${APP_ROUTES.ADMIN_USERS}?role=courier`);
  const table = page.getByRole('table', { name: 'Пользователи' });

  await table.getByRole('button', { name: 'Телефон' }).click();
  await expect.poll(() => requests.at(-1)?.get('sort')).toBe('phone');
  await table.getByRole('button', { name: 'Транспорт' }).click();
  await expect.poll(() => requests.at(-1)?.get('sort')).toBe('vehicle');
  await table.getByRole('button', { name: 'Доставлено' }).click();
  await expect.poll(() => requests.at(-1)?.get('sort')).toBe('orders_desc');
  await table.getByRole('button', { name: 'Статус' }).click();
  await expect.poll(() => requests.at(-1)?.get('sort')).toBe('status');

  await table.getByRole('button', { name: 'Транспорт' }).click();
  await page.getByRole('tab', { name: /Менеджеры/ }).click();
  await expect(page).not.toHaveURL(/sort=vehicle/);
});

test('should sort manager order offers table headers and mobile select', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const base = awaitingOrder();
  await stubManagerOrder(page, {
    ...base,
    offers: [
      {
        round: 1,
        status: 'declined',
        offeredAt: '2026-12-01T10:00:00.000Z',
        respondedAt: null,
        pickupEtaSec: 480,
        courier: { id: 1, name: 'Яков Первый', vehicleType: 'car' },
      },
      {
        round: 2,
        status: 'pending',
        offeredAt: '2026-12-01T10:02:00.000Z',
        respondedAt: null,
        pickupEtaSec: 180,
        courier: { id: 2, name: 'Анна Быстрая', vehicleType: 'foot' },
      },
    ],
  });

  await page.goto(`${APP_ROUTES.MANAGER_ORDERS}/${MANAGER_ORDER_ID}`);
  const section = page.locator('section', { hasText: 'Предложения курьерам' });
  await section.getByRole('button', { name: 'До забора' }).click();
  await expect(section.locator('tbody tr').first()).toContainText('Анна Быстрая');
  await section.getByRole('button', { name: 'До забора' }).click();
  await expect(section.locator('tbody tr').first()).toContainText('Яков Первый');

  await page.setViewportSize({ width: 375, height: 844 });
  await section.getByRole('combobox', { name: 'Сортировка' }).selectOption('pickup:asc');
  await expect(section.locator('li').first()).toContainText('Анна Быстрая');
});

test('should sort admin user card recent orders by headers and mobile select', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openAsAdmin(page);
  await page.route(`**${API_BASE_PATH}/admin/users/77`, (route) =>
    route.fulfill({
      json: {
        userId: 77,
        role: 'client',
        status: 'active',
        firstName: 'Иван',
        lastName: 'Заказчик',
        email: 'ivan@swiftdrop.test',
        phone: '+375291112233',
        avatarUrl: null,
        createdAt: '2026-12-01T08:00:00.000Z',
        lastLoginAt: null,
        login: { password: true, google: false, yandex: false },
        block: null,
        invite: null,
        deletion: null,
        courier: null,
        orders: {
          total: 2,
          delivered: 1,
          cancelled: 0,
          recent: [
            {
              orderId: 201,
              createdAt: '2026-12-01T10:00:00.000Z',
              from: 'Якуба Коласа 1',
              to: 'Минск 2',
              price: 15,
              status: 'delivered',
            },
            {
              orderId: 202,
              createdAt: '2026-12-02T10:00:00.000Z',
              from: 'Аэродромная 3',
              to: 'Кирова 4',
              price: 90,
              status: 'in_transit',
            },
          ],
        },
        history: [],
      },
    }),
  );

  await page.goto(`${APP_ROUTES.ADMIN_USERS}/77`);
  const table = page.getByRole('table', { name: 'Заказы' });
  await table.getByRole('button', { name: 'Маршрут' }).click();
  await expect(table.locator('tbody tr').first()).toContainText('№202');
  await table.getByRole('button', { name: 'Сумма' }).click();
  await expect(table.locator('tbody tr').first()).toContainText('№202');
  await table.getByRole('button', { name: 'Сумма' }).click();
  await expect(table.locator('tbody tr').first()).toContainText('№201');
});
