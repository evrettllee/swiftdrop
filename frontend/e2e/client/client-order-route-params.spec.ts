import { expect, type Page, test } from '@playwright/test';
import { ORDER_DETAILS_TEXTS } from '../../src/pages/order/config/texts';
import { AUTH_API_PATHS } from '../../src/shared/api/endpoints/auth';
import { ORDER_STATUS } from '../../src/shared/api/endpoints/order';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { APP_ROUTES, getOrderPath } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { type AppSocketStub, stubOrderLive } from '../support/app-socket';
import { stubMapbox } from '../support/mapbox';
import { buildTestOrderDetails, stubOrderCourier } from '../support/order-details';
import { PARCEL_SEGMENT, stubClientOrderRoute } from '../support/routing';

const ORDER_ID = 990006;
const NONEXISTENT_ORDER_ID = 999_999;
const INVALID_ORDER_PARAMS = ['new', 'abc', '0', '-1', '1.5', '9007199254740992'] as const;
const TEST_CLIENT = {
  userId: 990006,
  firstName: 'Анна',
  lastName: 'Тестова',
  email: 'order-route-params@example.com',
  phone: null,
  role: ROLE.CLIENT,
  emailVerified: true,
  avatarUrl: null,
};

let socket: AppSocketStub;

test.beforeEach(async ({ page }) => {
  await stubMapbox(page);
  socket = await stubOrderLive(page);
  await stubClientOrderRoute(page, ORDER_ID, () => [PARCEL_SEGMENT]);
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.ME}`, (route) =>
    route.fulfill({ json: TEST_CLIENT }),
  );
  await page.route(`**${API_BASE_PATH}/orders/${ORDER_ID}`, (route) =>
    route.fulfill({ json: buildTestOrderDetails(ORDER_ID, ORDER_STATUS.CONFIRMED) }),
  );
  await stubOrderCourier(page, ORDER_ID, () => ORDER_STATUS.CONFIRMED);
});

function trackOrderRequests(page: Page): string[] {
  const requests: string[] = [];

  page.on('request', (request) => {
    const pathname = new URL(request.url()).pathname;
    if (pathname.startsWith(`${API_BASE_PATH}${APP_ROUTES.ORDERS}/`)) {
      requests.push(pathname);
    }
  });

  return requests;
}

function notFoundHeading(page: Page) {
  return page.getByRole('heading', { name: ORDER_DETAILS_TEXTS.NOT_FOUND_TITLE, exact: true });
}

for (const invalidParam of INVALID_ORDER_PARAMS) {
  test(`should show not-found state without crash or request for /orders/${invalidParam}`, async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    const orderRequests = trackOrderRequests(page);
    page.on('pageerror', (error) => pageErrors.push(error));

    await page.goto(`${APP_ROUTES.ORDERS}/${invalidParam}`);

    await expect(notFoundHeading(page)).toBeVisible();
    await expect(
      page.getByRole('link', { name: ORDER_DETAILS_TEXTS.BACK_TO_ORDERS }),
    ).toHaveAttribute('href', APP_ROUTES.ORDERS);
    await expect(page.getByRole('heading', { name: 'Что-то пошло не так' })).toHaveCount(0);
    expect(pageErrors).toHaveLength(0);
    expect(orderRequests).toEqual([]);
    expect(socket.joins).toEqual([]);
  });
}

test('should show not-found state for a valid nonexistent order', async ({ page }) => {
  const orderRequests = trackOrderRequests(page);
  await page.route(`**${API_BASE_PATH}/orders/${NONEXISTENT_ORDER_ID}`, (route) =>
    route.fulfill({ status: 404, json: { message: 'Заказ не найден' } }),
  );

  await page.goto(getOrderPath(NONEXISTENT_ORDER_ID));

  await expect(notFoundHeading(page)).toBeVisible();
  expect(orderRequests.length).toBeGreaterThanOrEqual(1);
  expect(new Set(orderRequests)).toEqual(
    new Set([`${API_BASE_PATH}/orders/${NONEXISTENT_ORDER_ID}`]),
  );
});

test('should switch cleanly between valid and invalid order routes without full reload', async ({
  page,
}) => {
  const pageErrors: Error[] = [];
  const orderRequests = trackOrderRequests(page);
  page.on('pageerror', (error) => pageErrors.push(error));

  await page.goto(getOrderPath(ORDER_ID));
  await expect(page.getByRole('heading', { level: 1, name: `Заказ №${ORDER_ID}` })).toBeVisible();
  await expect.poll(() => socket.joins).toContain(ORDER_ID);
  await page.evaluate(() => {
    (window as Window & { __spaMarker?: boolean }).__spaMarker = true;
  });

  await page.evaluate((nextPath) => {
    window.history.pushState({}, '', nextPath);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, `${APP_ROUTES.ORDERS}/new`);

  await expect(notFoundHeading(page)).toBeVisible();
  expect(
    await page.evaluate(() => (window as Window & { __spaMarker?: boolean }).__spaMarker),
  ).toBe(true);
  expect(orderRequests.some((path) => path.endsWith('/new'))).toBe(false);
  expect(socket.joins).toEqual([ORDER_ID]);

  await page.evaluate((nextPath) => {
    window.history.pushState({}, '', nextPath);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, getOrderPath(ORDER_ID));

  await expect(page.getByRole('heading', { level: 1, name: `Заказ №${ORDER_ID}` })).toBeVisible();
  expect(
    await page.evaluate(() => (window as Window & { __spaMarker?: boolean }).__spaMarker),
  ).toBe(true);
  expect(pageErrors).toHaveLength(0);
});
