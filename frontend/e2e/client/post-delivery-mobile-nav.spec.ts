import { expect, test } from '@playwright/test';
import { ORDER_REVIEW_TEXTS } from '../../src/features/order-review/config/texts';
import { PROFILE_TEXTS } from '../../src/pages/profile/config/texts';
import { ORDERS_TEXTS } from '../../src/pages/orders/config/texts';
import { ORDER_STATUS } from '../../src/shared/api/endpoints/order';
import { APP_ROUTES, getOrderPath } from '../../src/shared/routes/app-routes';
import { stubOrderLive } from '../support/app-socket';
import { stubMyOrders } from '../support/client/my-orders';
import { myOrders } from '../support/client/my-orders-fixtures';
import { stubMapbox } from '../support/mapbox';
import { buildTestOrderCourier, buildTestOrderDetails } from '../support/order-details';
import { PARCEL_SEGMENT, stubClientOrderRoute } from '../support/routing';

test.use({ viewport: { width: 375, height: 844 } });

function singleUnratedOrders() {
  return myOrders().map((item) => ({
    ...item,
    hasReview: item.status === ORDER_STATUS.DELIVERED ? item.orderId !== 48201 : item.hasReview,
  }));
}

test('should show inline single-order reminder below heading and above tabs without overlapping bottom nav', async ({
  page,
}) => {
  await stubMyOrders(page, singleUnratedOrders());
  await page.route(/\/api\/support\/tickets(\?.*)?$/, (route) =>
    route.fulfill({ json: { items: [], nextCursor: null, total: 0 } }),
  );
  await page.goto(APP_ROUTES.PROFILE);
  const prompt = page.getByRole('status', {
    name: ORDER_REVIEW_TEXTS.promptTitle('№48201'),
  });
  await expect(prompt).toHaveCount(0);

  const logoutButton = page.getByRole('button', { name: PROFILE_TEXTS.SIGN_OUT });
  await logoutButton.scrollIntoViewIfNeeded();
  await logoutButton.click();
  await page
    .getByRole('dialog', { name: 'Выйти из аккаунта?' })
    .getByRole('button', { name: 'Отмена' })
    .click();

  await page.getByRole('link', { name: 'Поддержка' }).click();
  await expect(prompt).toHaveCount(0);

  await page.goto(APP_ROUTES.ORDERS);
  await expect(prompt).toBeVisible();
  expect(await prompt.evaluate((el) => getComputedStyle(el).position)).toBe('static');
  await expect(prompt).toContainText(ORDER_REVIEW_TEXTS.PROMPT_TEXT);

  const headingBox = await page.getByRole('heading', { level: 1 }).boundingBox();
  const promptBox = await prompt.boundingBox();
  const tabsBox = await page.getByRole('tablist').boundingBox();
  const bottomNavBox = await page.getByRole('navigation').last().boundingBox();
  expect(promptBox).not.toBeNull();
  expect(promptBox?.y ?? 0).toBeGreaterThanOrEqual(
    (headingBox?.y ?? 0) + (headingBox?.height ?? 0),
  );
  expect((promptBox?.y ?? 0) + (promptBox?.height ?? 0)).toBeLessThanOrEqual((tabsBox?.y ?? 0) + 2);
  expect((promptBox?.y ?? 0) + (promptBox?.height ?? 0)).toBeLessThanOrEqual(bottomNavBox?.y ?? 0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
});

test('should open review dialog for single order, persist dismissal across reload, and keep mobile aggregate reminder safe', async ({
  page,
}) => {
  await stubMyOrders(page, singleUnratedOrders());
  await page.goto(APP_ROUTES.ORDERS);

  const prompt = page.getByRole('status', { name: ORDER_REVIEW_TEXTS.promptTitle('№48201') });
  await expect(prompt).toBeVisible();

  await prompt.getByRole('button', { name: ORDER_REVIEW_TEXTS.RATE_ACTION }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(prompt).toBeVisible();

  await prompt.getByRole('button', { name: ORDER_REVIEW_TEXTS.PROMPT_DISMISS }).click();
  await expect(prompt).toHaveCount(0);
  await page.reload();
  await expect(prompt).toHaveCount(0);
  await expect(page.getByText(ORDERS_TEXTS.unratedReminder(1))).toHaveCount(0);
});

test('should hide inline prompt on order details and checkout routes while showing inline review form', async ({
  page,
}) => {
  await stubMyOrders(page, singleUnratedOrders());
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

  const prompt = page.getByRole('status', { name: ORDER_REVIEW_TEXTS.promptTitle('№48201') });
  await page.goto(getOrderPath(48201));
  await expect(page.getByRole('heading', { name: ORDER_REVIEW_TEXTS.FORM_TITLE })).toBeVisible();
  await expect(prompt).toHaveCount(0);

  await page.goto(getOrderPath(48202));
  await expect(prompt).toHaveCount(0);
  await page.goto(APP_ROUTES.ORDER_NEW);
  await expect(prompt).toHaveCount(0);
});
