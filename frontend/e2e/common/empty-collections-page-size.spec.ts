import { expect, test } from '@playwright/test';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { stubAuthorSupport } from '../support/author-support';
import { lastListRequest, stubMyOrders } from '../support/client/my-orders';
import { myOrders, olderOrders } from '../support/client/my-orders-fixtures';
import { stubZones, ZONES_PATH } from '../support/manager/manager-zones';
import { ROLE_NOTIFICATIONS_ROUTES, setupNotificationsStub } from '../support/notifications';

const MANY_ORDERS = [...myOrders(), ...olderOrders(20)];

test('should expose page-size selector in empty filtered client orders and restore populated limit', async ({
  page,
}) => {
  const stub = await stubMyOrders(page, MANY_ORDERS);
  await page.goto(`${APP_ROUTES.ORDERS}?q=999999`);

  await expect(page.getByRole('heading', { name: 'Ничего не найдено' })).toBeVisible();
  await expect(page.getByText(/из 0|Страница 1 из 1/)).toHaveCount(0);

  const pageSize = page.getByRole('combobox', { name: 'Показывать по' });
  await expect(pageSize).toBeVisible();
  await pageSize.selectOption('50');

  await page.goto(APP_ROUTES.ORDERS);
  await expect.poll(() => lastListRequest(stub)?.get('limit')).toBe('50');
  await expect(page.getByText('1–28 из 28')).toBeVisible();

  await page.setViewportSize({ width: 375, height: 844 });
  await page.goto(`${APP_ROUTES.ORDERS}?q=999999`);
  await expect(page.getByRole('heading', { name: 'Ничего не найдено' })).toBeVisible();
  await expect(page.getByText(/из 0|Страница 1 из 1/)).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Показывать по' })).toHaveValue('50');
});

test('should keep batch-size selector accessible in empty cursor feeds across support and notifications', async ({
  page,
}) => {
  const supportStub = await stubAuthorSupport(page, ROLE.CLIENT);
  supportStub.tickets = [];
  await page.goto(APP_ROUTES.SUPPORT);
  await expect(page.getByRole('heading', { name: 'Обращений пока нет' })).toBeVisible();
  await expect(page.getByText(/Показано/)).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Показывать по' }).selectOption('50');
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Показывать по' })).toHaveValue('50');

  await setupNotificationsStub(page, ROLE.CLIENT, []);
  await page.goto(ROLE_NOTIFICATIONS_ROUTES[ROLE.CLIENT]);
  await expect(page.getByText('Пока нет уведомлений')).toBeVisible();
  await expect(page.getByText(/Показано/)).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Показывать по' }).selectOption('100');
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Показывать по' })).toHaveValue('100');
});

test('should keep page-size selector accessible when manager zones search has zero matches', async ({
  page,
}) => {
  await stubZones(page);
  await page.goto(ZONES_PATH);

  await page.getByRole('searchbox', { name: 'Поиск зоны' }).fill('НетТакойЗоны');
  await expect(page.getByRole('heading', { name: 'Ничего не найдено' })).toBeVisible();
  await expect(page.getByText(/из 0|Страница 1 из 1/)).toHaveCount(0);

  const pageSize = page.getByRole('combobox', { name: 'Показывать по' });
  await expect(pageSize).toBeVisible();
  await pageSize.selectOption('50');
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Показывать по' })).toHaveValue('50');
});
