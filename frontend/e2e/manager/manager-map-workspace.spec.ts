import { expect, type Page, test } from '@playwright/test';
import {
  makeCourierFixture,
  MAP_PATH,
  mapCouriers,
  stubCouriersMap,
} from '../support/manager/manager-map';

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 375, height: 844 };

function modeGroup(page: Page) {
  return page.getByRole('radiogroup', { name: 'Режим отображения' });
}

test('should switch all desktop workspace modes, persist preference, and resize split panel via drag and keyboard', async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  await stubCouriersMap(page);
  await page.goto(MAP_PATH);

  const modes = modeGroup(page);
  await expect(modes.getByRole('radio', { name: 'Карта и список' })).toBeChecked();

  const panel = page.getByRole('region', { name: 'Курьеры на линии' });
  const initialBox = await panel.boundingBox();
  const separator = page.getByRole('separator', { name: 'Ширина списка курьеров' });
  const sepBox = await separator.boundingBox();
  expect(sepBox).not.toBeNull();

  await page.mouse.move((sepBox?.x ?? 0) + (sepBox?.width ?? 0) / 2, (sepBox?.y ?? 0) + 60);
  await page.mouse.down();
  await page.mouse.move((sepBox?.x ?? 0) + 90, (sepBox?.y ?? 0) + 60);
  await page.mouse.up();
  const resizedBox = await panel.boundingBox();
  expect((resizedBox?.width ?? 0) - (initialBox?.width ?? 0)).toBeGreaterThan(50);

  await separator.focus();
  await page.keyboard.press('ArrowLeft');
  const afterKeyBox = await panel.boundingBox();
  expect(afterKeyBox?.width ?? 0).toBeLessThan(resizedBox?.width ?? 0);

  await modes.getByRole('radio', { name: 'Только карта' }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Карта курьеров на линии' })).toBeVisible();

  await page.reload();
  await expect(modes.getByRole('radio', { name: 'Только карта' })).toBeChecked();
  await modes.getByRole('radio', { name: 'Карта и список' }).click();
  const restoredBox = await panel.boundingBox();
  expect(Math.round(restoredBox?.width ?? 0)).toBe(Math.round(afterKeyBox?.width ?? 0));

  await modes.getByRole('radio', { name: 'Таблица' }).click();
  await expect(page.getByRole('table', { name: 'Таблица курьеров на линии' })).toBeVisible();
  await page.reload();
  await expect(modes.getByRole('radio', { name: 'Таблица' })).toBeChecked();
});

test('should execute On map action, disable unavailable coordinates, and preserve modes across desktop and mobile transitions', async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  const stub = await stubCouriersMap(page);
  stub.items = [
    ...mapCouriers(),
    makeCourierFixture(6, 'Без Координат', null, { state: 'no_signal', phone: null }),
  ];
  await page.goto(MAP_PATH);

  await page.locator('aside').getByRole('button', { name: 'Свернуть меню' }).click();
  const mapRegion = page.getByRole('region', { name: 'Карта курьеров на линии' });
  const collapsedBox = await mapRegion.boundingBox();
  expect(collapsedBox?.width ?? 0).toBeGreaterThan(700);

  await modeGroup(page).getByRole('radio', { name: 'Таблица' }).click();
  const table = page.getByRole('table', { name: 'Таблица курьеров на линии' });
  await expect(
    table
      .locator('tbody tr', { hasText: 'Без Координат' })
      .getByRole('button', { name: 'На карте' }),
  ).toBeDisabled();
  await table
    .locator('tbody tr', { hasText: 'Алина Гордей' })
    .getByRole('button', { name: 'На карте' })
    .click();

  await expect(modeGroup(page).getByRole('radio', { name: 'Карта и список' })).toBeChecked();
  await expect(page).toHaveURL(/courier=1/);
  await expect(page.getByRole('region', { name: 'Курьер Алина Гордей' })).toBeVisible();

  await page.setViewportSize(PHONE);
  await expect(modeGroup(page).getByRole('radio', { name: 'Карта', exact: true })).toBeChecked();
  await modeGroup(page).getByRole('radio', { name: 'Список', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Курьеры на линии' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Сортировка' }).selectOption('name:desc');
  await expect(page).toHaveURL(/sort=name%3Adesc/);
  await page.getByRole('combobox', { name: 'Показывать по' }).selectOption('50');
  await expect(page).toHaveURL(/limit=50/);

  await page
    .locator('li', { hasText: 'Егор Тарасевич' })
    .getByRole('button', { name: 'На карте' })
    .click();
  await expect(modeGroup(page).getByRole('radio', { name: 'Карта', exact: true })).toBeChecked();
  await expect(page).toHaveURL(/courier=3/);

  await page.setViewportSize(DESKTOP);
  await expect(modeGroup(page).getByRole('radio', { name: 'Карта и список' })).toBeChecked();
  await expect(page).toHaveURL(/sort=name%3Adesc/);
  await expect(page).toHaveURL(/limit=50/);
});

test('should keep transport filter popover inside viewport in map-only mode across desktop resizes', async ({
  page,
}) => {
  await stubCouriersMap(page);
  await page.setViewportSize(DESKTOP);
  await page.goto(MAP_PATH);

  await modeGroup(page).getByRole('radio', { name: 'Только карта' }).click();
  await page.getByRole('button', { name: /^Транспорт/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Фильтр по транспорту' });
  await expect(dialog).toBeVisible();

  for (const vp of [DESKTOP, { width: 1024, height: 768 }, { width: 1920, height: 1080 }]) {
    await page.setViewportSize(vp);
    await expect
      .poll(async () => {
        const box = await dialog.boundingBox();
        if (box === null) {
          return { ok: false, reason: 'missing bounding box' };
        }
        const right = box.x + box.width;
        const ok = box.width >= 380 && box.x >= 8 && right <= vp.width - 8;
        return { ok, width: box.width, left: box.x, right, maxRight: vp.width - 8 };
      })
      .toMatchObject({ ok: true });
  }

  await dialog.getByText('Легковой').click();
  await dialog.getByRole('button', { name: /Показать/ }).click();
  await expect(page).toHaveURL(/vehicleType=car/);
});
