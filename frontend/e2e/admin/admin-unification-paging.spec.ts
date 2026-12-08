import { expect, test } from '@playwright/test';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { openAsAdmin } from '../support/admin/admin';
import { ADMIN_ANALYTICS_PATH, stubAdminAnalytics } from '../support/admin/admin-analytics';
import { TARIFFS_API, TARIFFS_PATH } from '../support/admin/admin-tariffs';

function makeTariffs(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    tariffId: 100 + index,
    name: `Тариф ${String(count - index).padStart(2, '0')}`,
    pricePerKm: 1 + index * 0.1,
    pricePerKg: 0.5,
    minPrice: 5 + index,
    fragileFee: 2,
    isActive: true,
    zones: [],
    updatedAt: new Date(Date.UTC(2026, 10, 1 + index)).toISOString(),
    updatedBy: null,
  }));
}

function makeFailures(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    lastAt: new Date(Date.UTC(2026, 10, 12, 12, 0 - index)).toISOString(),
    firstAt: new Date(Date.UTC(2026, 10, 12, 11, 50 - index)).toISOString(),
    service: index % 2 === 0 ? 'osrm' : 'nbrb',
    code: 'timeout',
    message: `failure-${index + 1}`,
    repeats: index + 1,
  }));
}

test('should sort and paginate admin tariffs and persist page size across reload', async ({
  page,
}) => {
  await openAsAdmin(page);
  await page.route(`**${TARIFFS_API}*`, (route) => route.fulfill({ json: makeTariffs(25) }));
  await page.goto(TARIFFS_PATH);

  const table = page.getByRole('table', { name: 'Тарифы' });
  await expect(table.locator('tbody tr')).toHaveCount(20);
  await expect(page.getByText('1–20 из 25')).toBeVisible();

  await table.getByRole('button', { name: 'Минимум, BYN' }).click();
  await expect(table.getByRole('columnheader', { name: 'Минимум, BYN' })).toHaveAttribute(
    'aria-sort',
    'ascending',
  );
  await expect(table.locator('tbody tr').first()).toContainText('Тариф 25');

  await page.getByRole('combobox', { name: 'Показывать по' }).selectOption('50');
  await expect(table.locator('tbody tr')).toHaveCount(25);
  await expect(page.getByText('1–25 из 25')).toBeVisible();

  await page.reload();
  await expect(table.locator('tbody tr')).toHaveCount(25);
});

test('should paginate service failures server-side and keep export independent of table paging', async ({
  page,
}) => {
  const stub = await stubAdminAnalytics(page);
  const failures = makeFailures(25);
  await page.route(`**${API_BASE_PATH}/admin/analytics/service/failures*`, (route) => {
    const search = new URL(route.request().url()).searchParams;
    stub.failureRequests.push(search);
    const limit = Number(search.get('limit') ?? '20');
    const p = Number(search.get('page') ?? '1');
    const sorted = search.get('sort') === 'repeats:desc' ? [...failures].reverse() : failures;
    return route.fulfill({
      json: {
        items: sorted.slice((p - 1) * limit, p * limit),
        total: failures.length,
        page: p,
        limit,
        period: { from: '2026-11-06', to: '2026-11-12' },
      },
    });
  });

  await page.goto(`${ADMIN_ANALYTICS_PATH}?tab=service`);
  const table = page.getByRole('table', { name: 'Последние сбои' });
  await expect(table.locator('tbody tr')).toHaveCount(20);
  await expect(page.getByText('1–20 из 25')).toBeVisible();

  await table.getByRole('button', { name: 'Повторов' }).click();
  await expect.poll(() => stub.failureRequests.at(-1)?.get('sort')).toBe('repeats:desc');

  await page.getByRole('combobox', { name: 'Показывать по' }).selectOption('50');
  await expect(table.locator('tbody tr')).toHaveCount(25);

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Выгрузить' }).click();
  const dialog = page.getByRole('dialog', { name: 'Выгрузить отчёт' });
  await dialog.getByText('CSV', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Выгрузить' }).click();
  await downloadPromise;
  expect(stub.exports.at(-1)?.has('page')).toBe(false);
  expect(stub.exports.at(-1)?.has('limit')).toBe(false);
});
