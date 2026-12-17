import { expect, test } from '@playwright/test';
import { SAVED_ADDRESSES_API_PATHS } from '../../src/entities/saved-address/config/saved-address';
import {
  CHECKOUT_SAVE_ADDRESS_TEXTS,
  CHECKOUT_SAVED_ADDRESS_TEXTS,
  CHECKOUT_TEXTS,
} from '../../src/pages/checkout/config/texts';
import { ORDERS_API_PATHS } from '../../src/shared/api/endpoints/order';
import { API_BASE_PATH, HTTP_METHOD, HTTP_STATUS } from '../../src/shared/api/request-config';
import { ROUTE_POINT, ROUTE_POINT_LABELS } from '../../src/shared/config/route-point';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import {
  checkoutAddressField,
  chooseAddress,
  fillPackage,
  TEST_PACKAGE,
} from '../support/client/checkout';
import { stubEstimatePrice, waitForReadySummary } from '../support/client/checkout-price';
import { buildStubSavedAddress, stubSavedAddressesApi } from '../support/client/saved-addresses';
import { openRoleCabinet } from '../support/collapsible-sidebar';
import { stubMapbox, TEST_ADDRESSES } from '../support/mapbox';

const STUB_ESTIMATE_PRICE = 9.23;

test.beforeEach(async ({ page }) => {
  await stubMapbox(page);
  await stubEstimatePrice(page, STUB_ESTIMATE_PRICE);
});

test('should clear coordinates on manual edit, preserve state on 422 zone error, and keep saved address if checkout fails', async ({
  page,
}) => {
  await openRoleCabinet(page, ROLE.CLIENT);
  const api = await stubSavedAddressesApi(page, [
    buildStubSavedAddress(1, {
      label: 'Дача',
      city: 'Брест',
      street: 'улица Загородная',
      house: '1',
      apartment: '5',
      latitude: 52.1,
      longitude: 23.7,
      isDefault: true,
    }),
  ]);

  await page.goto(APP_ROUTES.ORDER_NEW);
  const pickupGroup = page.getByRole('group', {
    name: ROUTE_POINT_LABELS[ROUTE_POINT.PICKUP],
    exact: true,
  });
  const deliveryGroup = page.getByRole('group', {
    name: ROUTE_POINT_LABELS[ROUTE_POINT.DELIVERY],
    exact: true,
  });

  await pickupGroup.getByRole('button', { name: CHECKOUT_SAVED_ADDRESS_TEXTS.TRIGGER }).click();
  await page
    .getByRole('dialog', { name: CHECKOUT_SAVED_ADDRESS_TEXTS.POPOVER_LABEL })
    .getByRole('button', { name: /Дача/ })
    .click();
  await expect(pickupGroup.getByLabel(CHECKOUT_SAVE_ADDRESS_TEXTS.LABEL)).toHaveCount(0);

  await chooseAddress(
    checkoutAddressField(page, ROUTE_POINT.DELIVERY),
    deliveryGroup,
    TEST_ADDRESSES.PRITYTSKOGO,
  );
  await deliveryGroup
    .getByLabel(CHECKOUT_SAVE_ADDRESS_TEXTS.LABEL)
    .setChecked(true, { force: true });

  await fillPackage(page, TEST_PACKAGE);
  await page.getByLabel(CHECKOUT_TEXTS.RECIPIENT_PHONE, { exact: true }).fill('+375291234567');
  await page.route(`**${API_BASE_PATH}${ORDERS_API_PATHS.ORDERS}`, (route) =>
    route.fulfill({
      status: HTTP_STATUS.UNPROCESSABLE_CONTENT,
      json: { message: 'Адрес за пределами зоны доставки' },
    }),
  );

  await waitForReadySummary(page);

  await page.getByRole('button', { name: CHECKOUT_TEXTS.SUBMIT }).click();
  await expect(page.getByText('Адрес за пределами зоны доставки')).toBeVisible();
  await expect(pickupGroup.getByLabel(CHECKOUT_TEXTS.APARTMENT)).toHaveValue('5');
  expect(api.createCalls).toBe(1);
  expect(api.items.some((item) => item.street === TEST_ADDRESSES.PRITYTSKOGO.street)).toBe(true);
  await expect(deliveryGroup.getByLabel(CHECKOUT_SAVE_ADDRESS_TEXTS.LABEL)).toHaveCount(0);

  await page.reload();
  await expect(pickupGroup.getByLabel(CHECKOUT_TEXTS.APARTMENT)).toHaveValue('5');

  await checkoutAddressField(page, ROUTE_POINT.PICKUP).fill('улица Невыбранная');
  await page.getByRole('button', { name: CHECKOUT_TEXTS.SUBMIT }).click();
  await expect(pickupGroup.getByText(CHECKOUT_TEXTS.ADDRESS_REQUIRED)).toBeVisible();

  await page.setViewportSize({ width: 375, height: 844 });
  await deliveryGroup.getByRole('button', { name: CHECKOUT_SAVED_ADDRESS_TEXTS.TRIGGER }).click();
  await expect(
    page.getByRole('dialog', {
      name: CHECKOUT_SAVED_ADDRESS_TEXTS.sheetTitle(ROUTE_POINT.DELIVERY),
    }),
  ).toBeVisible();
});

test('should deduplicate same pickup and delivery save and continue checkout when address save fails', async ({
  page,
}) => {
  await openRoleCabinet(page, ROLE.CLIENT);
  const api = await stubSavedAddressesApi(page, []);

  await page.goto(APP_ROUTES.ORDER_NEW);
  const pickupGroup = page.getByRole('group', {
    name: ROUTE_POINT_LABELS[ROUTE_POINT.PICKUP],
    exact: true,
  });
  const deliveryGroup = page.getByRole('group', {
    name: ROUTE_POINT_LABELS[ROUTE_POINT.DELIVERY],
    exact: true,
  });

  await pickupGroup.getByRole('button', { name: CHECKOUT_SAVED_ADDRESS_TEXTS.TRIGGER }).click();
  await expect(
    page
      .getByRole('dialog', { name: CHECKOUT_SAVED_ADDRESS_TEXTS.POPOVER_LABEL })
      .getByText(CHECKOUT_SAVED_ADDRESS_TEXTS.EMPTY),
  ).toBeVisible();
  await page.keyboard.press('Escape');

  await chooseAddress(
    checkoutAddressField(page, ROUTE_POINT.PICKUP),
    pickupGroup,
    TEST_ADDRESSES.SVERDLOVA,
  );
  await chooseAddress(
    checkoutAddressField(page, ROUTE_POINT.DELIVERY),
    deliveryGroup,
    TEST_ADDRESSES.SVERDLOVA,
  );
  await pickupGroup.getByLabel(CHECKOUT_SAVE_ADDRESS_TEXTS.LABEL).setChecked(true, { force: true });
  await deliveryGroup
    .getByLabel(CHECKOUT_SAVE_ADDRESS_TEXTS.LABEL)
    .setChecked(true, { force: true });

  await fillPackage(page, TEST_PACKAGE);
  await page.getByLabel(CHECKOUT_TEXTS.RECIPIENT_PHONE, { exact: true }).fill('+375291234567');

  let orderCalls = 0;
  await page.route(`**${API_BASE_PATH}${SAVED_ADDRESSES_API_PATHS.ROOT}`, (route) =>
    route.request().method() === HTTP_METHOD.POST
      ? route.fulfill({ status: HTTP_STATUS.CONFLICT, json: { message: 'Лимит 20' } })
      : route.continue(),
  );
  const ORDER_CREATED_STATUS = 201;
  await page.route(`**${API_BASE_PATH}${ORDERS_API_PATHS.ORDERS}`, (route) => {
    orderCalls += 1;
    return route.fulfill({ status: ORDER_CREATED_STATUS, json: { orderId: 901 } });
  });

  await waitForReadySummary(page);

  await page.getByRole('button', { name: CHECKOUT_TEXTS.SUBMIT }).click();
  await expect(page.getByText(CHECKOUT_SAVE_ADDRESS_TEXTS.LIMIT_TITLE)).toBeVisible();
  await expect.poll(() => orderCalls).toBe(1);
  expect(api.createCalls).toBe(0);
});
