import { expect, test } from '@playwright/test';
import { ANALYTICS_EXPORT_TEXTS } from '../../src/features/analytics-export/config/export-config';
import { ANALYTICS_PATH, stubAnalytics } from '../support/manager/manager-analytics';

const MANAGER_EXPORT_URL = /\/api\/manager\/analytics\/export(\?.*)?$/;

test('should render zone analytics before couriers, sort columns, and pin Без зоны last', async ({
  page,
}) => {
  await stubAnalytics(page);
  await page.goto(ANALYTICS_PATH);

  const zonesHeading = page.getByRole('heading', { level: 2, name: 'По зонам' });
  const couriersHeading = page.getByRole('heading', { level: 2, name: 'Курьеры' });
  await expect(zonesHeading).toBeVisible();
  await expect(page.getByText('Зона по адресу забора')).toBeVisible();

  const zonesBox = await zonesHeading.boundingBox();
  const couriersBox = await couriersHeading.boundingBox();
  expect(zonesBox?.y ?? 0).toBeLessThan(couriersBox?.y ?? 0);

  const table = page.getByRole('table', { name: 'По зонам' });
  const rows = table.locator('tbody tr');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toHaveText('Минск21492%33 мин53\u00A0402');
  await expect(rows.nth(3)).toHaveText('Без зоны4——156');
  await expect(table.getByRole('columnheader', { name: 'Заказов' })).toHaveAttribute(
    'aria-sort',
    'descending',
  );

  await table.getByRole('button', { name: 'Заказов' }).click();
  await expect(table.getByRole('columnheader', { name: 'Заказов' })).toHaveAttribute(
    'aria-sort',
    'ascending',
  );
  await expect(rows.nth(0)).toContainText('Боровляны');
  await expect(rows.nth(2)).toContainText('Минск');
  await expect(rows.nth(3)).toContainText('Без зоны');

  await table.getByRole('button', { name: 'Выручка, BYN' }).click();
  await expect(rows.nth(0)).toContainText('Минск');
  await expect(rows.nth(3)).toContainText('Без зоны');
});

test('should update zones on period change, keep URL synced, and ignore stale responses', async ({
  page,
}) => {
  const stub = await stubAnalytics(page);
  stub.zones = (search) => {
    const from = search.get('from');
    const name =
      from === '2026-09-27' ? 'Минск 30д' : from === '2026-07-29' ? 'Минск 90д' : 'Минск 7д';

    return [
      {
        zoneId: 1,
        name,
        orders: 214,
        onTime: 197,
        onTimeTotal: 214,
        averageDeliveryMinutes: 33,
        manualAssigned: 5,
        revenue: 3402,
      },
    ];
  };

  await page.goto(ANALYTICS_PATH);
  await expect(page.getByRole('table', { name: 'По зонам' })).toContainText('Минск 7д');

  const slowRoute = /\/api\/manager\/analytics\/summary\?from=2026-09-27/;
  let entered = false;
  let releaseSlow: () => void = () => undefined;
  await page.route(slowRoute, async (route) => {
    entered = true;
    await new Promise<void>((resolve) => {
      releaseSlow = resolve;
    });
    await route.fallback();
  });

  const period = page.getByRole('combobox', { name: 'Период' });
  await period.selectOption('30d');
  await expect(page).toHaveURL(`${ANALYTICS_PATH}?period=30d`);
  await expect.poll(() => entered).toBe(true);
  await period.selectOption('90d');
  await expect(page).toHaveURL(`${ANALYTICS_PATH}?period=90d`);

  releaseSlow();
  await expect(page.getByRole('table', { name: 'По зонам' })).toContainText('Минск 90д');
  await expect(page.getByText('Минск 30д')).toHaveCount(0);

  await page.unroute(slowRoute);
  await period.selectOption('30d');
  await expect(page).toHaveURL(`${ANALYTICS_PATH}?period=30d`);
  await expect(page.getByRole('table', { name: 'По зонам' })).toContainText('Минск 30д');

  await page.reload();
  await expect(page.getByRole('table', { name: 'По зонам' })).toContainText('Минск 30д');
});

test('should show empty state, handle load error with retry, and export zones report with failure fallback', async ({
  page,
}) => {
  const stub = await stubAnalytics(page);
  stub.zones = [];
  await page.goto(`${ANALYTICS_PATH}?period=30d`);

  await expect(page.getByText('За период заказов по зонам не было')).toBeVisible();
  await expect(page.getByRole('table', { name: 'По зонам' })).toHaveCount(0);

  stub.zones = undefined;
  stub.failure = 500;
  await page.getByRole('combobox', { name: 'Период' }).selectOption('90d');
  await expect(page).toHaveURL(`${ANALYTICS_PATH}?period=90d`);
  await expect(page.getByRole('alert').first()).toContainText('Слишком много запросов аналитики');
  await expect(page.getByRole('combobox', { name: 'Период' })).toHaveValue('90d');

  stub.failure = null;
  await page.getByRole('button', { name: 'Повторить' }).first().click();
  await expect(page.getByRole('table', { name: 'По зонам' })).toContainText('Минск');

  let exportAttempt = 0;
  const captured: URLSearchParams[] = [];
  await page.route(MANAGER_EXPORT_URL, (route) => {
    exportAttempt += 1;
    const search = new URL(route.request().url()).searchParams;
    captured.push(search);
    if (exportAttempt === 1) {
      return route.fulfill({ status: 400, json: { message: 'Неизвестный раздел' } });
    }

    return route.fulfill({
      body: 'zone-csv',
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition':
          'attachment; filename="swiftdrop-manager-analytics-2026-07-29-2026-10-26.csv"',
      },
    });
  });

  await page.getByRole('button', { name: ANALYTICS_EXPORT_TEXTS.BUTTON }).click();
  const dialog = page.getByRole('dialog', { name: ANALYTICS_EXPORT_TEXTS.TITLE });
  await dialog.getByText('CSV', { exact: true }).click();
  await dialog.getByText('По зонам', { exact: true }).click();
  await dialog.getByRole('button', { name: ANALYTICS_EXPORT_TEXTS.SUBMIT }).click();
  await expect(dialog.getByRole('alert').getByText('Неизвестный раздел')).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await dialog.getByRole('button', { name: ANALYTICS_EXPORT_TEXTS.SUBMIT }).click();
  expect((await downloadPromise).suggestedFilename()).toBe(
    'swiftdrop-manager-analytics-2026-07-29-2026-10-26.csv',
  );
  expect(Object.fromEntries(captured[1])).toEqual({
    from: '2026-07-29',
    to: '2026-10-26',
    format: 'csv',
    sections: 'zones',
  });
});
