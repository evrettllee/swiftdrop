import { expect, type Page, test } from '@playwright/test';
import { z } from 'zod';
import { PRICE_TEXTS } from '../../src/entities/price/config/texts';
import { SAVED_ADDRESSES_API_PATHS } from '../../src/entities/saved-address/config/saved-address';
import { ADDRESSES_TEXTS } from '../../src/pages/addresses/config/texts';
import {
  CHECKOUT_SAVE_ADDRESS_TEXTS,
  CHECKOUT_SAVED_ADDRESS_TEXTS,
  CHECKOUT_TEXTS,
} from '../../src/pages/checkout/config/texts';
import { ORDERS_API_PATHS } from '../../src/shared/api/endpoints/order';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import {
  ROUTE_POINT,
  ROUTE_POINT_LABELS,
  type RoutePointKind,
} from '../../src/shared/config/route-point';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import {
  capturePostBody,
  checkoutAddressField,
  chooseAddress,
  fillPackage,
  TEST_PACKAGE,
} from '../support/client/checkout';
import { registerClient } from '../support/client/client';
import { addressName, stubMapbox, TEST_ADDRESSES } from '../support/mapbox';
import { STRIPE_CHECKOUT_ORIGIN, stubStripeCheckout } from '../support/stripe';

function routeGroup(page: Page, point: RoutePointKind) {
  return page.getByRole('group', { name: ROUTE_POINT_LABELS[point], exact: true });
}

test.beforeEach(async ({ page }) => {
  await stubMapbox(page);
});

test('should persist saved addresses on real backend, select independently without sending addressId, and keep order snapshot after delete', async ({
  page,
}) => {
  await registerClient(page.request);
  await page.goto(APP_ROUTES.ADDRESSES);

  await page.getByRole('button', { name: ADDRESSES_TEXTS.ADD_ADDRESS }).click();
  const dialog = page.getByRole('dialog', { name: ADDRESSES_TEXTS.CREATE_DIALOG_TITLE });
  await dialog.getByRole('button', { name: 'Дом', exact: true }).click();
  await chooseAddress(
    dialog.getByLabel(ADDRESSES_TEXTS.FIELD_ADDRESS, { exact: true }),
    dialog,
    TEST_ADDRESSES.SVERDLOVA,
  );
  await dialog.getByLabel(ADDRESSES_TEXTS.FIELD_APARTMENT).fill('12');
  await dialog.getByLabel(ADDRESSES_TEXTS.FIELD_IS_DEFAULT).setChecked(true, { force: true });
  await dialog.getByRole('button', { name: ADDRESSES_TEXTS.SAVE }).click();

  await page.getByRole('button', { name: ADDRESSES_TEXTS.ADD_ADDRESS }).click();
  await dialog.getByRole('button', { name: ADDRESSES_TEXTS.OTHER_LABEL, exact: true }).click();
  await dialog.getByLabel(ADDRESSES_TEXTS.FIELD_CUSTOM_LABEL).fill('Офис');
  await chooseAddress(
    dialog.getByLabel(ADDRESSES_TEXTS.FIELD_ADDRESS, { exact: true }),
    dialog,
    TEST_ADDRESSES.PRITYTSKOGO,
  );
  await dialog.getByLabel(ADDRESSES_TEXTS.FIELD_APARTMENT).fill('402');
  await dialog.getByRole('button', { name: ADDRESSES_TEXTS.SAVE }).click();

  await page.getByRole('link', { name: 'Новый заказ' }).click();
  const pickupGroup = routeGroup(page, ROUTE_POINT.PICKUP);
  const deliveryGroup = routeGroup(page, ROUTE_POINT.DELIVERY);

  await pickupGroup.getByRole('button', { name: CHECKOUT_SAVED_ADDRESS_TEXTS.TRIGGER }).click();
  const pickerDialog = page.getByRole('dialog', {
    name: CHECKOUT_SAVED_ADDRESS_TEXTS.POPOVER_LABEL,
  });
  await expect(pickerDialog.locator('button').first()).toContainText('Дом');
  await expect(pickerDialog.locator('button').first()).toContainText(
    CHECKOUT_SAVED_ADDRESS_TEXTS.DEFAULT_BADGE,
  );
  await pickerDialog.getByRole('button', { name: /Дом/ }).click();
  await expect(pickupGroup.getByLabel(CHECKOUT_SAVE_ADDRESS_TEXTS.LABEL)).toHaveCount(0);

  await deliveryGroup.getByRole('button', { name: CHECKOUT_SAVED_ADDRESS_TEXTS.TRIGGER }).click();
  await pickerDialog.getByRole('button', { name: /Офис/ }).click();
  await expect(deliveryGroup.getByLabel(CHECKOUT_SAVE_ADDRESS_TEXTS.LABEL)).toHaveCount(0);
  await expect(checkoutAddressField(page, ROUTE_POINT.DELIVERY)).toHaveValue(
    addressName(TEST_ADDRESSES.PRITYTSKOGO),
  );

  await fillPackage(page, TEST_PACKAGE);
  await expect(page.getByText(PRICE_TEXTS.TOTAL, { exact: true })).toBeVisible();

  const orderCapture = await capturePostBody(page, ORDERS_API_PATHS.ORDERS);
  await stubStripeCheckout(page);

  await page.getByRole('button', { name: CHECKOUT_TEXTS.SUBMIT }).click();
  const createdOrder = z.object({ orderId: z.number() }).parse(await orderCapture.body);
  const capturedBody = await orderCapture.requestBody;
  await page.waitForURL((url) => url.origin === STRIPE_CHECKOUT_ORIGIN);
  expect(JSON.stringify(capturedBody)).not.toContain('addressId');

  const listAfter = await page.request.get(`${API_BASE_PATH}${SAVED_ADDRESSES_API_PATHS.ROOT}`);
  expect(listAfter.ok()).toBe(true);
  const savedItems = z.array(z.object({ addressId: z.number() })).parse(await listAfter.json());
  expect(savedItems.length).toBeGreaterThan(0);
  for (const item of savedItems) {
    const deleteRes = await page.request.delete(
      `${API_BASE_PATH}${SAVED_ADDRESSES_API_PATHS.byId(item.addressId)}`,
      { headers: { 'X-Requested-With': 'swiftdrop' } },
    );
    expect(deleteRes.ok()).toBe(true);
  }

  const listAfterDelete = await page.request.get(
    `${API_BASE_PATH}${SAVED_ADDRESSES_API_PATHS.ROOT}`,
  );
  expect(listAfterDelete.ok()).toBe(true);
  expect(await listAfterDelete.json()).toEqual([]);

  await page.goto(`${APP_ROUTES.ORDERS}/${createdOrder.orderId}`);
  await expect(page.getByText(TEST_ADDRESSES.SVERDLOVA.street)).toBeVisible();
});

test('should save checked manual checkout addresses once on submit without setting default', async ({
  page,
}) => {
  await registerClient(page.request);
  await page.goto(APP_ROUTES.ORDER_NEW);

  const pickupGroup = routeGroup(page, ROUTE_POINT.PICKUP);
  const deliveryGroup = routeGroup(page, ROUTE_POINT.DELIVERY);

  await chooseAddress(
    checkoutAddressField(page, ROUTE_POINT.PICKUP),
    pickupGroup,
    TEST_ADDRESSES.SVERDLOVA,
  );
  await chooseAddress(
    checkoutAddressField(page, ROUTE_POINT.DELIVERY),
    deliveryGroup,
    TEST_ADDRESSES.PRITYTSKOGO,
  );

  const savePickup = pickupGroup.getByLabel(CHECKOUT_SAVE_ADDRESS_TEXTS.LABEL);
  const saveDelivery = deliveryGroup.getByLabel(CHECKOUT_SAVE_ADDRESS_TEXTS.LABEL);
  await expect(savePickup).not.toBeChecked();
  await expect(saveDelivery).not.toBeChecked();

  await savePickup.setChecked(true, { force: true });
  await expect(saveDelivery).not.toBeChecked();
  await fillPackage(page, TEST_PACKAGE);
  await stubStripeCheckout(page);
  const summary = page.getByRole('complementary', { name: CHECKOUT_TEXTS.SECTION_SUMMARY });
  await expect(summary.getByText(PRICE_TEXTS.TOTAL, { exact: true })).toBeVisible();

  await page.getByRole('button', { name: CHECKOUT_TEXTS.SUBMIT }).click();
  await page.waitForURL((url) => url.origin === STRIPE_CHECKOUT_ORIGIN);
  await expect
    .poll(async () => {
      const res = await page.request.get(`${API_BASE_PATH}${SAVED_ADDRESSES_API_PATHS.ROOT}`);
      return (await res.json()) as unknown[];
    })
    .toHaveLength(1);

  const savedRes = await page.request.get(`${API_BASE_PATH}${SAVED_ADDRESSES_API_PATHS.ROOT}`);
  const saved = z
    .array(z.object({ street: z.string(), label: z.string().nullable(), isDefault: z.boolean() }))
    .parse(await savedRes.json());
  expect(saved).toEqual([
    { street: TEST_ADDRESSES.SVERDLOVA.street, label: null, isDefault: false },
  ]);
});
