import { expect, test } from '@playwright/test';
import { ORDER_STATUS } from '../../src/shared/api/endpoints/order';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { fromFixedNow, runClockFromFixedNow } from '../support/clock';
import { buildOrder, stubManagerOrders } from '../support/manager/manager-orders';

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 375, height: 844 };

function longWaitOrder(idOffset: number, ageMs: number) {
  return {
    ...buildOrder(idOffset, ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT),
    statusChangedAt: fromFixedNow(-ageMs).toISOString(),
  };
}

test('should format manager order waiting durations adaptively with tooltip and preserve numeric sort', async ({
  page,
}) => {
  await runClockFromFixedNow(page);
  await page.setViewportSize(DESKTOP);
  const stub = await stubManagerOrders(page);
  stub.status = ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT;

  const items = [
    longWaitOrder(0, 75_561 * 60_000),
    longWaitOrder(1, 95 * 60_000),
    longWaitOrder(2, 5 * 60_000),
    longWaitOrder(3, 30_000),
  ];

  await page.route(`**${API_BASE_PATH}/manager/orders?*`, async (route) => {
    const url = new URL(route.request().url());
    stub.lists.push(url);
    const sort = url.searchParams.get('sort') ?? 'statusChangedAt:asc';
    const sorted = sort === 'statusChangedAt:desc' ? [...items].reverse() : items;
    const isCursor = url.searchParams.get('cursor') !== null;
    await route.fulfill({
      json: isCursor
        ? { items: sorted, nextCursor: null, total: sorted.length }
        : { items: sorted, page: 1, limit: 20, total: sorted.length, until: 48240 },
    });
  });

  await page.goto(`${APP_ROUTES.MANAGER_ORDERS}?status=attention`);

  const table = page.getByRole('table', { name: 'Заказы' });
  await expect(table.getByText('52 д 11 ч')).toBeVisible();
  await expect(table.getByText('1 ч 35 мин')).toBeVisible();
  await expect(table.getByText('5 мин', { exact: true })).toBeVisible();
  await expect(table.getByText('Менее минуты')).toBeVisible();
  await expect(table.getByText('52 д 11 ч')).toHaveClass(/text-warning/);

  await table.getByText('52 д 11 ч').hover();
  await expect(page.getByRole('tooltip')).toHaveText('52 д 11 ч 21 мин');

  await page.getByRole('columnheader', { name: 'Статус и ожидание' }).click();
  await expect.poll(() => stub.lists.at(-1)?.searchParams.get('sort')).toBe('statusChangedAt:desc');

  await page.setViewportSize(PHONE);
  await expect(page.getByText('Ждёт 52 д 11 ч')).toBeVisible();
  await expect(page.getByText('Ждёт 1 ч 35 мин')).toBeVisible();
  await expect(page.getByText('Ждёт 5 мин', { exact: true })).toBeVisible();
  await expect(page.getByText('Ждёт менее минуты')).toBeVisible();
});
