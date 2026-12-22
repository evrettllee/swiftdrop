import { expect, test } from '@playwright/test';
import { ANALYTICS_PATH, COURIERS_PATH, stubAnalytics } from '../support/manager/manager-analytics';
import { makeCourierFixture, MAP_PATH, stubCouriersMap } from '../support/manager/manager-map';

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };

test('should open courier quick view from map table without leaving table mode and keep On map action', async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  const stub = await stubCouriersMap(page);
  stub.items = [
    makeCourierFixture(1, 'Дмитрий Соколов', [53.9, 27.55], {
      vehicleType: 'car',
      state: 'on_order',
      activeOrder: { orderId: 901, status: 'in_transit' },
      ratingAverage: 4.9,
      ratingCount: 18,
      phone: '+375291112233',
      positionAgeSec: 12,
    }),
  ];
  await page.goto(MAP_PATH);
  await page
    .getByRole('radiogroup', { name: 'Режим отображения' })
    .getByRole('radio', { name: 'Таблица' })
    .click();

  const table = page.getByRole('table', { name: 'Таблица курьеров на линии' });
  await table.getByRole('button', { name: 'Курьер: Дмитрий Соколов' }).click();
  const dialog = page.getByRole('dialog', { name: 'Курьер: Дмитрий Соколов' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('4,9')).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Позвонить курьеру' })).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(table).toBeVisible();
  await expect(table.getByRole('link', { name: /№901/ })).toBeVisible();
  await expect(table.getByRole('button', { name: 'На карте' })).toBeEnabled();
});

test('should open courier quick view from analytics summary, full list, and mobile cards', async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  await stubAnalytics(page);
  await page.goto(ANALYTICS_PATH);

  const trigger = page
    .getByRole('table', { name: 'Курьеры за период' })
    .getByRole('button', { name: 'Курьер: Дмитрий Соколов' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Курьер: Дмитрий Соколов' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('46')).toBeVisible();
  await expect(dialog.getByText('93%')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  await page.goto(COURIERS_PATH);
  await page
    .getByRole('table', { name: 'Курьеры за период' })
    .getByRole('button', { name: 'Курьер: Алина Гордей' })
    .click();
  await expect(page.getByRole('dialog', { name: 'Курьер: Алина Гордей' })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.setViewportSize(MOBILE);
  await page.getByRole('button', { name: 'Курьер: Павел Новик' }).click();
  const mobileDialog = page.getByRole('dialog', { name: 'Курьер' });
  await expect(mobileDialog).toBeVisible();
  await expect(mobileDialog.getByText('Павел Новик')).toBeVisible();
});
