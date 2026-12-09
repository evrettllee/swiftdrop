import { expect, type Page, test } from '@playwright/test';
import { ORDER_STATUS } from '../../src/shared/api/endpoints/order';
import { FIRST_ORDER_ID, stubManagerOrders } from '../support/manager/manager-orders';

test.use({ viewport: { width: 1440, height: 1000 } });

const SECOND_ORDER_ID = FIRST_ORDER_ID - 1;

function menuButton(page: Page, orderId: number) {
  return page.getByRole('button', { name: `Действия с заказом №${orderId}` });
}

function menu(page: Page, orderId: number) {
  return page.getByRole('menu', { name: `Действия с заказом №${orderId}` });
}

async function openFirstMenu(page: Page): Promise<void> {
  const orders = await stubManagerOrders(page);
  orders.status = ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT;
  await page.goto('/manager/orders');
  await menuButton(page, FIRST_ORDER_ID).click();
  await expect(menu(page, FIRST_ORDER_ID)).toBeVisible();
}

test('should keep the menu above the next rows so a click there reaches the menu', async ({
  page,
}) => {
  await openFirstMenu(page);
  const box = await menuButton(page, SECOND_ORDER_ID).boundingBox();
  const point = {
    x: (box?.x ?? 0) + (box?.width ?? 0) / 2,
    y: (box?.y ?? 0) + (box?.height ?? 0) / 2,
  };

  const isInsideMenu = await page.evaluate(
    ({ x, y }) => document.elementFromPoint(x, y)?.closest('[role="menu"]') !== null,
    point,
  );
  expect(isInsideMenu).toBe(true);
  await expect(menu(page, FIRST_ORDER_ID)).toHaveCSS('background-color', /rgb\(/);

  await page.mouse.click(point.x, point.y);
  await expect(menu(page, SECOND_ORDER_ID)).toHaveCount(0);
  await expect(menuButton(page, SECOND_ORDER_ID)).not.toHaveAttribute('aria-expanded', 'true');
});

test('should move through items with keyboard, open with Enter, and restore focus on Escape', async ({
  page,
}) => {
  await openFirstMenu(page);
  const firstMenu = menu(page, FIRST_ORDER_ID);
  const items = firstMenu.getByRole('menuitem');

  await expect(items.first()).toBeFocused();
  await expect(firstMenu.getByRole('separator')).toHaveCount(1);
  await page.keyboard.press('End');
  await expect(items.last()).toBeFocused();
  await page.keyboard.press('Home');
  await expect(items.first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(items.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(items.last()).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(firstMenu).toBeHidden();
  await expect(menuButton(page, FIRST_ORDER_ID)).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(firstMenu).toBeVisible();
  await expect(items.first()).toBeFocused();
});

test('should keep menu inside viewport on narrow scrollable table and mobile cards without triggering row navigation', async ({
  page,
}) => {
  const orders = await stubManagerOrders(page);
  orders.status = ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT;
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/manager/orders');

  await page.locator('table').evaluate((el) => {
    const scroller = el.parentElement;
    if (scroller !== null) {
      scroller.scrollLeft = scroller.scrollWidth;
    }
  });
  await menuButton(page, FIRST_ORDER_ID).click();
  const desktopMenu = menu(page, FIRST_ORDER_ID);
  await expect(desktopMenu).toBeVisible();
  const desktopBoundsOk = await desktopMenu.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return (
      r.left >= 0 &&
      r.right <= document.documentElement.clientWidth &&
      r.top >= 0 &&
      r.bottom <= window.innerHeight
    );
  });
  expect(desktopBoundsOk).toBe(true);
  await expect(page).toHaveURL(/\/manager\/orders$/);

  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 375, height: 844 });
  await menuButton(page, FIRST_ORDER_ID).click();
  const mobileMenu = menu(page, FIRST_ORDER_ID);
  await expect(mobileMenu).toBeVisible();
  const mobileBoundsOk = await mobileMenu.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return (
      r.left >= 0 &&
      r.right <= document.documentElement.clientWidth &&
      r.top >= 0 &&
      r.bottom <= window.innerHeight
    );
  });
  expect(mobileBoundsOk).toBe(true);
  await expect(page).toHaveURL(/\/manager\/orders$/);
});

test('should close the menu by a click outside it', async ({ page }) => {
  await openFirstMenu(page);

  await page.getByRole('heading', { level: 1 }).click();

  await expect(menu(page, FIRST_ORDER_ID)).toBeHidden();
});
