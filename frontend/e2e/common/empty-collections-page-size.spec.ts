import { expect, test } from '@playwright/test';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { stubAuthorSupport } from '../support/author-support';
import { lastListRequest, stubMyOrders } from '../support/client/my-orders';
import { myOrders, olderOrders } from '../support/client/my-orders-fixtures';
import { stubZones, ZONES_PATH } from '../support/manager/manager-zones';
import { makeRawNotification, ROLE_NOTIFICATIONS_ROUTES, setupNotificationsStub } from '../support/notifications';

const MANY_ORDERS = [...myOrders(), ...olderOrders(20)];

test('should hide empty pagination controls in client orders while preserving saved page size', async ({
  page,
}) => {
  const stub = await stubMyOrders(page, MANY_ORDERS);
  await page.goto(APP_ROUTES.ORDERS);

  const pageSize = page.getByRole('combobox', { name: 'Показывать по' });
  await expect(pageSize).toBeVisible();
  await pageSize.selectOption('50');
  await expect.poll(() => lastListRequest(stub)?.get('limit')).toBe('50');

  await page.goto(`${APP_ROUTES.ORDERS}?q=999999`);
  await expect(page.getByRole('heading', { name: 'Ничего не найдено' })).toBeVisible();
  await expect(page.getByText(/из 0|Страница 1 из 1/)).toHaveCount(0);
  await expect(pageSize).toHaveCount(0);

  await page.goto(APP_ROUTES.ORDERS);
  await expect.poll(() => lastListRequest(stub)?.get('limit')).toBe('50');
  await expect(page.getByText('1–28 из 28')).toBeVisible();
  await expect(pageSize).toHaveValue('50');

  await page.setViewportSize({ width: 375, height: 844 });
  await page.goto(`${APP_ROUTES.ORDERS}?q=999999`);
  await expect(page.getByRole('heading', { name: 'Ничего не найдено' })).toBeVisible();
  await expect(page.getByText(/Показано|из 0/)).toHaveCount(0);
  await expect(pageSize).toHaveCount(0);

  await page.goto(APP_ROUTES.ORDERS);
  await expect(pageSize).toHaveValue('50');
});

test('should hide batch-size selector and counter in empty cursor feeds and restore when records arrive', async ({
  page,
}) => {
  const supportStub = await stubAuthorSupport(page, ROLE.CLIENT);
  supportStub.tickets = [];
  await page.goto(APP_ROUTES.SUPPORT);
  await expect(page.getByRole('heading', { name: 'Обращений пока нет' })).toBeVisible();
  await expect(page.getByText(/Показано/)).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Показывать по' })).toHaveCount(0);

  const notifStub = await setupNotificationsStub(page, ROLE.CLIENT, [
    makeRawNotification(1, { isRead: true }),
  ]);
  await page.goto(ROLE_NOTIFICATIONS_ROUTES[ROLE.CLIENT]);
  await page.getByRole('combobox', { name: 'Показывать по' }).selectOption('100');

  await page.getByLabel('Статус').selectOption('unread');
  await expect(page.getByText('Ничего не найдено')).toBeVisible();
  await expect(page.getByText(/Показано/)).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Показывать по' })).toHaveCount(0);

  await page.locator('section').getByRole('button', { name: 'Сбросить фильтры' }).click();
  await expect(page.getByRole('combobox', { name: 'Показывать по' })).toHaveValue('100');
  expect(notifStub.items).toHaveLength(1);
});

test('should hide pagination when manager zones search has zero matches and restore saved size', async ({
  page,
}) => {
  await stubZones(page);
  await page.goto(ZONES_PATH);

  const pageSize = page.getByRole('combobox', { name: 'Показывать по' });
  await pageSize.selectOption('50');

  await page.getByRole('searchbox', { name: 'Поиск зоны' }).fill('НетТакойЗоны');
  await expect(page.getByRole('heading', { name: 'Ничего не найдено' })).toBeVisible();
  await expect(page.getByText(/из 0|Страница 1 из 1/)).toHaveCount(0);
  await expect(pageSize).toHaveCount(0);

  await page.getByRole('searchbox', { name: 'Поиск зоны' }).fill('');
  await expect(pageSize).toHaveValue('50');
});
