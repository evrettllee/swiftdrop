import { expect, test } from '@playwright/test';
import { COURIERS_PATH, stubAnalytics } from '../support/manager/manager-analytics';
import { stubSupport, SUPPORT_PATH } from '../support/manager/manager-support';
import { stubZones, ZONES_PATH } from '../support/manager/manager-zones';

function makeZone(index: number) {
  return {
    id: 10 + index,
    name: `Зона ${String(index + 1).padStart(2, '0')}`,
    tariff: { id: 2, name: 'Минск, стандарт' },
    priority: index + 1,
    isActive: true,
    vertexCount: 4,
    areaKm2: 10 + index,
    updatedAt: '2026-10-20T09:00:00.000Z',
    ring: [
      [27.4 + index * 0.001, 53.9],
      [27.41 + index * 0.001, 53.9],
      [27.41 + index * 0.001, 53.91],
      [27.4 + index * 0.001, 53.91],
    ] as [number, number][],
  };
}

test('should sort manager support queue and clamp invalid page bounds', async ({ page }) => {
  const stub = await stubSupport(page);
  const template = stub.tickets[0];
  stub.tickets = Array.from({ length: 25 }, (_, index) => ({
    ...template,
    id: 200 + index,
    title: `Обращение ${index + 1}`,
    status: 'open',
    awaitingStaff: true,
    lastMessageAt: new Date(Date.UTC(2026, 10, 12, 10, index)).toISOString(),
    createdAt: new Date(Date.UTC(2026, 10, 12, 9, index)).toISOString(),
  }));
  await page.goto(`${SUPPORT_PATH}?page=9`);

  await expect(page).toHaveURL(/page=2/);
  await page.getByRole('combobox', { name: 'Показывать по' }).selectOption('50');
  await expect(page).toHaveURL(/limit=50/);
  await expect(page.getByText('1–25 из 25')).toBeVisible();

  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole('combobox', { name: 'Сортировка' }).selectOption('createdAt:desc');
  await expect(page).toHaveURL(/sort=createdAt%3Adesc/);
});

test('should paginate and sort manager zones while rendering all map polygons', async ({ page }) => {
  const stub = await stubZones(page);
  stub.zones = Array.from({ length: 25 }, (_, index) => makeZone(index));
  await page.goto(ZONES_PATH);

  const table = page.getByRole('table', { name: 'Зоны обслуживания' });
  const polygons = page.getByRole('region', { name: 'Карта зон обслуживания' }).locator('path.map-zone');
  await expect(table.locator('tbody tr')).toHaveCount(20);
  await expect(page.getByText('1–20 из 25')).toBeVisible();
  await expect(polygons).toHaveCount(25);

  await table.getByRole('button', { name: 'Приоритет' }).click();
  await expect(table.getByRole('columnheader', { name: 'Приоритет' })).toHaveAttribute(
    'aria-sort',
    'descending',
  );
  await expect(table.locator('tbody tr').first()).toContainText('Зона 25');

  await page.getByRole('combobox', { name: 'Показывать по' }).selectOption('50');
  await expect(table.locator('tbody tr')).toHaveCount(25);
  await expect(page.getByText('1–25 из 25')).toBeVisible();

  await page.reload();
  await expect(table.locator('tbody tr')).toHaveCount(25);
});

test('should persist page size on manager analytics couriers table', async ({ page }) => {
  const stub = await stubAnalytics(page);
  await page.goto(COURIERS_PATH);

  await page.getByRole('combobox', { name: 'Показывать по' }).selectOption('50');
  await expect(page).toHaveURL(/limit=50/);
  await expect.poll(() => stub.couriers.at(-1)?.get('limit')).toBe('50');

  await page.goto(COURIERS_PATH);
  await expect.poll(() => stub.couriers.at(-1)?.get('limit')).toBe('50');
  await expect(page.getByText('1–23 из 23')).toBeVisible();
});
