import { readFile } from 'node:fs/promises';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { AUTH_API_PATHS } from '../../src/shared/api/endpoints/auth';
import {
  API_BASE_PATH,
  CSRF_HEADER_NAME,
  CSRF_HEADER_VALUE,
} from '../../src/shared/api/request-config';
import { ANALYTICS_EXPORT_TEXTS } from '../../src/features/analytics-export/config/export-config';
import { paceStandLogin } from '../support/admin/admin-pace';
import {
  parseXlsxZonesSheet,
  runZoneFixtureAction,
  ZONE_EMPTY_PERIOD,
  ZONE_REAL_EMAIL,
  ZONE_REAL_PASSWORD,
  ZONE_REAL_PERIOD,
} from '../support/manager/manager-analytics-zones-real';

const ANALYTICS_PATH = '/manager/analytics';
const EXPECTED_NORTH = {
  name: 'Зона Север E2E',
  orders: 3,
  onTime: 1,
  onTimeTotal: 2,
  averageDeliveryMinutes: 37.5,
  manualAssigned: 2,
  revenue: 30.75,
};
const EXPECTED_SOUTH = {
  name: 'Зона Юг E2E',
  orders: 2,
  onTime: 0,
  onTimeTotal: 0,
  averageDeliveryMinutes: 20,
  manualAssigned: 0,
  revenue: 14.4,
};
const EXPECTED_NONE = {
  zoneId: null,
  name: 'Без зоны',
  orders: 1,
  onTime: 1,
  onTimeTotal: 1,
  averageDeliveryMinutes: 20,
  manualAssigned: 0,
  revenue: 15,
};

async function verifySortingAllColumns(table: Locator): Promise<void> {
  const rows = table.locator('tbody tr');
  for (const label of ['Зона', 'Вовремя', 'Среднее время', 'Вручную назначено', 'Выручка, BYN']) {
    await table.getByRole('button', { name: label }).click();
    await expect(rows.first()).toContainText('Зона Север E2E');
    await expect(rows.last()).toContainText('Без зоны');
  }
  await table.getByRole('button', { name: 'Выручка, BYN' }).click();
  await expect(rows.first()).toContainText('Зона Юг E2E');
  await expect(rows.last()).toContainText('Без зоны');
}

async function verifyZonesExports(page: Page): Promise<void> {
  await page.getByRole('button', { name: ANALYTICS_EXPORT_TEXTS.BUTTON }).click();
  const dialog = page.getByRole('dialog', { name: ANALYTICS_EXPORT_TEXTS.TITLE });
  await dialog.getByText('CSV', { exact: true }).click();
  await dialog.getByText('По зонам', { exact: true }).click();
  const csvPromise = page.waitForEvent('download');
  await dialog.getByRole('button', { name: ANALYTICS_EXPORT_TEXTS.SUBMIT }).click();
  const csvText = (await readFile((await (await csvPromise).path()) ?? '', 'utf8')).replace(
    /^\uFEFF/,
    '',
  );
  expect(csvText.trim().split('\r\n')).toEqual([
    'Зона;Заказов;Вовремя %;Среднее время мин;Вручную назначено;Выручка BYN',
    'Зона Север E2E;3;50;37,5;2;30,75',
    'Зона Юг E2E;2;;20,0;0;14,40',
    'Без зоны;1;100;20,0;0;15,00',
  ]);

  await page.getByRole('button', { name: ANALYTICS_EXPORT_TEXTS.BUTTON }).click();
  await dialog.getByText('Excel (XLSX)', { exact: true }).click();
  const xlsxPromise = page.waitForEvent('download');
  await dialog.getByRole('button', { name: ANALYTICS_EXPORT_TEXTS.SUBMIT }).click();
  const sheetRows = parseXlsxZonesSheet(await readFile((await (await xlsxPromise).path()) ?? ''));
  expect(sheetRows).toEqual([
    ['Зона', 'Заказов', 'Вовремя %', 'Среднее время мин', 'Вручную назначено', 'Выручка BYN'],
    ['Зона Север E2E', 3, 0.5, 37.5, 2, 30.75],
    ['Зона Юг E2E', 2, null, 20, 0, 14.4],
    ['Без зоны', 1, 1, 20, 0, 15],
  ]);
}

async function verifyEmptyPeriodAndExport(page: Page): Promise<void> {
  await page.goto(
    `${ANALYTICS_PATH}?period=custom&from=${ZONE_EMPTY_PERIOD.from}&to=${ZONE_EMPTY_PERIOD.to}`,
  );
  await expect(page.getByText('За период заказов по зонам не было')).toBeVisible();
  await expect(page.getByRole('table', { name: 'По зонам' })).toHaveCount(0);

  await page.getByRole('button', { name: ANALYTICS_EXPORT_TEXTS.BUTTON }).click();
  const dialog = page.getByRole('dialog', { name: ANALYTICS_EXPORT_TEXTS.TITLE });
  await dialog.getByText('CSV', { exact: true }).click();
  await dialog.getByText('По зонам', { exact: true }).click();
  const emptyPromise = page.waitForEvent('download');
  await dialog.getByRole('button', { name: ANALYTICS_EXPORT_TEXTS.SUBMIT }).click();
  const emptyText = (await readFile((await (await emptyPromise).path()) ?? '', 'utf8')).replace(
    /^\uFEFF/,
    '',
  );
  expect(emptyText.trim().split('\r\n')).toEqual([
    'Зона;Заказов;Вовремя %;Среднее время мин;Вручную назначено;Выручка BYN',
  ]);
}

test.describe('real backend manager zone analytics', () => {
  test.beforeAll(() => {
    runZoneFixtureAction('seed');
  });

  test.afterAll(() => {
    runZoneFixtureAction('cleanup');
  });

  test('should verify live zone aggregation, sorting, empty period, and CSV/XLSX exports', async ({
    page,
  }) => {
    await paceStandLogin();
    const login = await page.request.post(`${API_BASE_PATH}${AUTH_API_PATHS.LOGIN}`, {
      headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE },
      data: { email: ZONE_REAL_EMAIL, password: ZONE_REAL_PASSWORD },
    });
    expect(login.ok(), await login.text()).toBe(true);

    const summaryRes = await page.request.get(
      `${API_BASE_PATH}/manager/analytics/summary?from=${ZONE_REAL_PERIOD.from}&to=${ZONE_REAL_PERIOD.to}`,
    );
    expect(summaryRes.ok()).toBe(true);
    const summary = (await summaryRes.json()) as { zones: unknown[] };
    expect(summary.zones).toEqual([
      { ...EXPECTED_NORTH, zoneId: expect.any(Number) },
      { ...EXPECTED_SOUTH, zoneId: expect.any(Number) },
      EXPECTED_NONE,
    ]);

    await page.goto(
      `${ANALYTICS_PATH}?period=custom&from=${ZONE_REAL_PERIOD.from}&to=${ZONE_REAL_PERIOD.to}`,
    );
    const table = page.getByRole('table', { name: 'По зонам' });
    const rows = table.locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toHaveText('Зона Север E2E350%37,5 мин231');
    await expect(rows.nth(1)).toHaveText('Зона Юг E2E2—20 мин014');
    await expect(rows.nth(2)).toHaveText('Без зоны1100%20 мин015');

    await verifySortingAllColumns(table);
    await verifyZonesExports(page);
    await verifyEmptyPeriodAndExport(page);
  });
});
