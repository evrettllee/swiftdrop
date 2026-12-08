import { expect, type Page, test } from '@playwright/test';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { lastListRequest, stubMyOrders } from '../support/client/my-orders';
import { myOrders, olderOrders } from '../support/client/my-orders-fixtures';

const MANY_ORDERS = [...myOrders(), ...olderOrders(47)];

function cards(page: Page) {
  return page.getByRole('tabpanel').getByRole('link', { name: /^№/ });
}

test('should persist client orders page size across reload, filters, and desktop-mobile viewports', async ({
  page,
}) => {
  const stub = await stubMyOrders(page, MANY_ORDERS);
  await page.goto(APP_ROUTES.ORDERS);
  await expect(cards(page)).toHaveCount(20);
  await expect(page.getByText('1–20 из 55')).toBeVisible();

  await page.getByRole('combobox', { name: 'Показывать по' }).selectOption('50');
  await expect(page).toHaveURL(`${APP_ROUTES.ORDERS}?limit=50`);
  await expect(cards(page)).toHaveCount(50);
  await expect(page.getByText('1–50 из 55')).toBeVisible();
  await expect.poll(() => lastListRequest(stub)?.get('limit')).toBe('50');

  await page.goto(APP_ROUTES.PROFILE);
  await page.goto(APP_ROUTES.ORDERS);
  await expect(cards(page)).toHaveCount(50);
  await expect.poll(() => lastListRequest(stub)?.get('limit')).toBe('50');

  await page.getByRole('tab', { name: /^Завершённые/ }).click();
  await expect(cards(page)).toHaveCount(50);
  await expect.poll(() => lastListRequest(stub)?.get('limit')).toBe('50');

  await page.setViewportSize({ width: 375, height: 812 });
  await page.reload();
  await expect(cards(page)).toHaveCount(50);
  await expect(page.getByText('Показано 50 из 53')).toBeVisible();

  await page.getByRole('combobox', { name: 'Показывать по' }).selectOption('20');
  await expect(cards(page)).toHaveCount(20);
  await expect(page.getByText('Показано 20 из 53')).toBeVisible();
  await expect.poll(() => lastListRequest(stub)?.get('cursor')).toBe('');
});

test('should clamp out-of-range page query back to valid last page', async ({ page }) => {
  await stubMyOrders(page, MANY_ORDERS);
  await page.goto(`${APP_ROUTES.ORDERS}?page=99`);

  await expect(page).toHaveURL(`${APP_ROUTES.ORDERS}?page=3`);
  await expect(page.getByText('41–55 из 55')).toBeVisible();
  await expect(cards(page)).toHaveCount(15);
});
