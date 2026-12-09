import { expect, test } from '@playwright/test';
import { MANAGER_ORDERS_TEXTS } from '../../src/pages/manager/orders/config/texts';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { MAP_PATH, stubCouriersMap } from '../support/manager/manager-map';
import { stubManagerOrders } from '../support/manager/manager-orders';
import { stubZones, ZONES_PATH } from '../support/manager/manager-zones';

test('should keep body scroll locked across nested dialogs and restore focus from action menu', async ({
  page,
}) => {
  await stubZones(page);
  await page.goto(ZONES_PATH);
  await page.getByRole('link', { name: 'Изменить зону Минск, центр' }).click();

  const editorDialog = page.getByRole('dialog', { name: 'Изменить зону «Минск, центр»' });
  await expect(editorDialog).toBeVisible();
  await editorDialog.getByRole('textbox', { name: 'Название' }).fill('Центр обновлён');
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe('hidden');

  const editorCloseBtn = editorDialog.getByRole('button', { name: 'Закрыть' });
  await editorCloseBtn.focus();
  await editorCloseBtn.press('Enter');
  const discardDialog = page.getByRole('dialog', { name: 'Отменить изменения?' });
  await expect(discardDialog).toBeVisible();
  await expect.poll(() => page.locator('dialog[open]').count()).toBe(2);

  for (let i = 0; i < 5; i += 1) {
    await page.keyboard.press('Tab');
    await expect
      .poll(() =>
        page.evaluate(() => {
          const dialogs = document.querySelectorAll('dialog[open]');
          const top = dialogs[dialogs.length - 1];
          return Boolean(top?.contains(document.activeElement));
        }),
      )
      .toBe(true);
  }

  await page.keyboard.press('Shift+Tab');
  await expect
    .poll(() =>
      page.evaluate(() => {
        const dialogs = document.querySelectorAll('dialog[open]');
        const top = dialogs[dialogs.length - 1];
        return Boolean(top?.contains(document.activeElement));
      }),
    )
    .toBe(true);

  await page.mouse.click(5, 5);
  await expect(discardDialog).toBeHidden();
  await expect(editorDialog).toBeVisible();
  await expect(editorCloseBtn).toBeFocused();
  await expect(page.evaluate(() => document.body.style.overflow)).resolves.toBe('hidden');

  await page.keyboard.press('Escape');
  await expect(discardDialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(discardDialog).toBeHidden();
  await expect(editorDialog).toBeVisible();
  await expect(page.evaluate(() => document.body.style.overflow)).resolves.toBe('hidden');

  await editorCloseBtn.click();
  await discardDialog.getByRole('button', { name: 'Отменить изменения' }).click();
  await expect(editorDialog).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe('');

  await stubManagerOrders(page);
  await page.goto(APP_ROUTES.MANAGER_ORDERS);
  const menuTrigger = page.locator('button[aria-haspopup="menu"]').first();
  await menuTrigger.click();
  await page.getByRole('menuitem', { name: 'Отменить заказ' }).click();
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(menuTrigger).toBeFocused();
});

test('should keep fit tabs focus ring unclipped, fade overflow, and contain sheet overscroll', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 844 });
  await stubManagerOrders(page);
  await page.goto(APP_ROUTES.MANAGER_ORDERS);

  const tablist = page.getByRole('tablist', { name: MANAGER_ORDERS_TEXTS.TABS_LABEL });
  await expect(tablist).toBeVisible();
  await expect
    .poll(() =>
      tablist.evaluate((el) => {
        const cs = getComputedStyle(el);
        return cs.maskImage || cs.webkitMaskImage;
      }),
    )
    .not.toBe('none');

  await tablist.getByRole('tab', { name: /^Требуют внимания/ }).focus();
  await page.keyboard.press('End');
  const focusInfo = await tablist.evaluate((el) => {
    const active = document.activeElement;
    const cs = active ? getComputedStyle(active) : null;
    return {
      outlineOffset: cs?.outlineOffset,
      outlineStyle: cs?.outlineStyle,
      scrollLeft: el.scrollLeft,
      docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  expect(focusInfo.outlineOffset).toBe('-2px');
  expect(focusInfo.outlineStyle).toBe('solid');
  expect(focusInfo.scrollLeft).toBeGreaterThan(0);
  expect(focusInfo.docOverflow).toBeLessThanOrEqual(0);

  await page.getByRole('button', { name: 'Фильтры' }).click();
  const sheetOverscroll = await page
    .locator('dialog[open]')
    .evaluate((dlg) => getComputedStyle(dlg).overscrollBehaviorY);
  expect(sheetOverscroll).toBe('contain');
  await expect(page.evaluate(() => document.body.style.overflow)).resolves.toBe('hidden');
  for (let i = 0; i < 16; i += 1) {
    await page.keyboard.press('Tab');
    await expect
      .poll(() =>
        page.evaluate(() =>
          Boolean(document.querySelector('dialog[open]')?.contains(document.activeElement)),
        ),
      )
      .toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe('');
});

test('should omit empty pagination border wrapper in couriers split list and table', async ({
  page,
}) => {
  const stub = await stubCouriersMap(page);
  stub.items = [];
  await page.goto(MAP_PATH);

  const emptyHeading = page.getByRole('heading', { name: 'Курьеров на линии нет' });
  await expect(emptyHeading).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Страницы' })).toHaveCount(0);
  await expect(page.locator('main div.border-t')).toHaveCount(0);

  await page.getByRole('radio', { name: 'Таблица' }).click();
  await expect(emptyHeading).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Страницы' })).toHaveCount(0);
  await expect(page.locator('main div.border-t')).toHaveCount(0);
});
