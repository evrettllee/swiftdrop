import { expect, test } from '@playwright/test';
import { ORDER_REVIEW_TEXTS } from '../../src/features/order-review/config/texts';
import { PROFILE_TEXTS } from '../../src/pages/profile/config/texts';
import { ORDER_STATUS } from '../../src/shared/api/endpoints/order';
import { APP_ROUTES, getOrderPath } from '../../src/shared/routes/app-routes';
import { stubOrderLive } from '../support/app-socket';
import { myOrders } from '../support/client/my-orders-fixtures';
import { stubMyOrders } from '../support/client/my-orders';
import { stubMapbox } from '../support/mapbox';
import { buildTestOrderCourier, buildTestOrderDetails } from '../support/order-details';
import { PARCEL_SEGMENT, stubClientOrderRoute } from '../support/routing';

test.use({ viewport: { width: 375, height: 844 } });

test('should suppress mobile prompt on profile and support, and restore floating on orders without displacing content', async ({
  page,
}) => {
  await stubMyOrders(page, myOrders());
  await page.route(/\/api\/support\/tickets(\?.*)?$/, (route) =>
    route.fulfill({ json: { items: [], nextCursor: null, total: 0 } }),
  );
  await page.goto(APP_ROUTES.PROFILE);

  const prompt = page.getByRole('complementary', {
    name: ORDER_REVIEW_TEXTS.promptTitle('№48201'),
  });
  await expect(prompt).toHaveCount(0);

  const logoutButton = page.getByRole('button', { name: PROFILE_TEXTS.SIGN_OUT });
  await logoutButton.scrollIntoViewIfNeeded();
  await logoutButton.click();
  const logoutDialog = page.getByRole('dialog', { name: 'Выйти из аккаунта?' });
  await expect(logoutDialog).toBeVisible();
  await logoutDialog.getByRole('button', { name: 'Отмена' }).click();

  await page.getByRole('link', { name: 'Поддержка' }).click();
  await expect(page).toHaveURL(APP_ROUTES.SUPPORT);
  await expect(prompt).toHaveCount(0);

  await page.goto(APP_ROUTES.ORDERS);
  await expect(prompt).toBeVisible();

  const heading = page.getByRole('heading', { level: 1 });
  const headingBoxWithPrompt = await heading.boundingBox();
  const promptBox = await prompt.boundingBox();
  const bottomNavBox = await page.getByRole('navigation').last().boundingBox();
  expect(promptBox).not.toBeNull();
  expect(bottomNavBox).not.toBeNull();
  expect((promptBox?.y ?? 0) + (promptBox?.height ?? 0)).toBeLessThanOrEqual(bottomNavBox?.y ?? 0);

  await prompt.getByRole('button', { name: ORDER_REVIEW_TEXTS.PROMPT_DISMISS }).click();
  await expect(prompt).toHaveCount(0);
  const headingBoxWithoutPrompt = await heading.boundingBox();
  expect(
    Math.abs((headingBoxWithPrompt?.y ?? 0) - (headingBoxWithoutPrompt?.y ?? 0)),
  ).toBeLessThanOrEqual(2);
});

test('should keep review dialog, horizontal actions, and persistent dismissal working from mobile prompt', async ({
  page,
}) => {
  await stubMyOrders(page, myOrders());
  await page.goto(APP_ROUTES.ORDERS);

  const prompt = page.getByRole('complementary', {
    name: ORDER_REVIEW_TEXTS.promptTitle('№48201'),
  });
  await expect(prompt).toBeVisible();

  const dismissButton = prompt.getByRole('button', { name: ORDER_REVIEW_TEXTS.PROMPT_DISMISS });
  const rateButton = prompt.getByRole('button', { name: ORDER_REVIEW_TEXTS.RATE_ACTION });
  const [dismissBox, rateBox] = await Promise.all([
    dismissButton.boundingBox(),
    rateButton.boundingBox(),
  ]);
  expect(Math.abs((dismissBox?.y ?? 0) - (rateBox?.y ?? 0))).toBeLessThanOrEqual(2);
  expect((dismissBox?.x ?? 0) + (dismissBox?.width ?? 0)).toBeLessThanOrEqual(rateBox?.x ?? 0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);

  await rateButton.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(prompt).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(prompt).toBeVisible();

  await dismissButton.click();
  await expect(prompt).toHaveCount(0);
  await page.reload();
  await expect(prompt).toHaveCount(0);
});

test('should hide prompt on active delivery, delivered order with inline review form, and checkout, restoring on orders', async ({
  page,
}) => {
  await stubMyOrders(page, myOrders());
  await stubOrderLive(page);
  await stubMapbox(page);
  await stubClientOrderRoute(page, 48201, () => [PARCEL_SEGMENT]);
  await stubClientOrderRoute(page, 48202, () => [PARCEL_SEGMENT]);
  await page.route(/\/api\/orders\/4820[12]$/, (route) => {
    const id = route.request().url().endsWith('48201') ? 48201 : 48202;
    const status = id === 48201 ? ORDER_STATUS.DELIVERED : ORDER_STATUS.IN_TRANSIT;
    return route.fulfill({ json: buildTestOrderDetails(id, status) });
  });
  await page.route(/\/api\/orders\/4820[12]\/courier$/, (route) => {
    const status = route.request().url().includes('48201')
      ? ORDER_STATUS.DELIVERED
      : ORDER_STATUS.IN_TRANSIT;
    return route.fulfill({ json: buildTestOrderCourier(status) });
  });

  const prompt = page.getByRole('complementary', {
    name: ORDER_REVIEW_TEXTS.promptTitle('№48201'),
  });
  await page.goto(APP_ROUTES.ORDERS);
  await expect(prompt).toBeVisible();

  await page.goto(getOrderPath(48201));
  await expect(page.getByRole('heading', { name: ORDER_REVIEW_TEXTS.FORM_TITLE })).toBeVisible();
  await expect(prompt).toHaveCount(0);

  await page.goto(getOrderPath(48202));
  await expect(page.getByRole('heading', { level: 1 })).toContainText('№48202');
  await expect(prompt).toHaveCount(0);

  await page.goto(APP_ROUTES.ORDER_NEW);
  await expect(prompt).toHaveCount(0);

  await page.goto(APP_ROUTES.ORDERS);
  await expect(prompt).toBeVisible();
});
