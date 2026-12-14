import { expect, test } from '@playwright/test';
import { CANCEL_TEXTS, PAYMENT_TEXTS } from '../../src/pages/order/config/texts';
import { ORDERS_API_PATHS } from '../../src/shared/api/endpoints/order';
import { PAYMENTS_API_PATHS } from '../../src/shared/api/endpoints/payment';
import { formatMoney } from '../../src/shared/lib/format/format';
import { getOrderPath } from '../../src/shared/routes/app-routes';
import { capturePostBody } from '../support/client/checkout';
import {
  countPosts,
  createdOrderSchema,
  ESTIMATE_CURRENCY,
  openFilledCheckout,
  stubEstimatePrice,
  submitCheckoutButton,
} from '../support/client/checkout-price';
import { STRIPE_CHECKOUT_ORIGIN, stubStripeCheckout } from '../support/stripe';

const LOW_ESTIMATE_PRICE = 4.5;
const HIGH_ESTIMATE_PRICE = 45.5;

test('should start payment and redirect to Stripe when created order price matches displayed estimate', async ({
  page,
}) => {
  await stubStripeCheckout(page);
  const paymentPosts = await countPosts(page, PAYMENTS_API_PATHS.PAYMENTS);
  await openFilledCheckout(page);
  await submitCheckoutButton(page).click();
  await page.waitForURL((url) => url.origin === STRIPE_CHECKOUT_ORIGIN);
  expect(paymentPosts.count).toBe(1);
});

test('should preserve order, prevent automatic payment, and warn on price increase and decrease', async ({
  page,
}) => {
  await stubEstimatePrice(page, LOW_ESTIMATE_PRICE);
  await openFilledCheckout(page);
  const paymentPosts = await countPosts(page, PAYMENTS_API_PATHS.PAYMENTS);
  const orderCapture = await capturePostBody(page, ORDERS_API_PATHS.ORDERS);
  await submitCheckoutButton(page).click();
  const createdIncrease = createdOrderSchema.parse(await orderCapture.body);
  await page.waitForURL(`**${getOrderPath(createdIncrease.orderId)}`);
  await expect(page.getByText(PAYMENT_TEXTS.PRICE_CHANGED_TITLE)).toBeVisible();
  await expect(
    page.getByText(
      PAYMENT_TEXTS.priceChangedBody(
        formatMoney(LOW_ESTIMATE_PRICE, ESTIMATE_CURRENCY),
        formatMoney(createdIncrease.price, createdIncrease.currency),
      ),
    ),
  ).toBeVisible();
  expect(paymentPosts.count).toBe(0);

  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await stubEstimatePrice(page, HIGH_ESTIMATE_PRICE);
  await openFilledCheckout(page, false);
  const decreasePayments = await countPosts(page, PAYMENTS_API_PATHS.PAYMENTS);
  const decreaseCapture = await capturePostBody(page, ORDERS_API_PATHS.ORDERS);
  await submitCheckoutButton(page).click();
  const createdDecrease = createdOrderSchema.parse(await decreaseCapture.body);
  await page.waitForURL(`**${getOrderPath(createdDecrease.orderId)}`);
  await expect(
    page.getByText(
      PAYMENT_TEXTS.priceChangedBody(
        formatMoney(HIGH_ESTIMATE_PRICE, ESTIMATE_CURRENCY),
        formatMoney(createdDecrease.price, createdDecrease.currency),
      ),
    ),
  ).toBeVisible();
  expect(decreasePayments.count).toBe(0);
});

test('should allow explicit payment after price change using the existing order', async ({
  page,
}) => {
  await stubStripeCheckout(page);
  await stubEstimatePrice(page, LOW_ESTIMATE_PRICE);
  await openFilledCheckout(page);
  const paymentPosts = await countPosts(page, PAYMENTS_API_PATHS.PAYMENTS);
  const orderCapture = await capturePostBody(page, ORDERS_API_PATHS.ORDERS);
  const orderPosts = await countPosts(page, ORDERS_API_PATHS.ORDERS);
  await submitCheckoutButton(page).click();
  const created = createdOrderSchema.parse(await orderCapture.body);
  await page.waitForURL(`**${getOrderPath(created.orderId)}`);
  expect(paymentPosts.count).toBe(0);
  await page
    .getByRole('button', { name: PAYMENT_TEXTS.pay(formatMoney(created.price, created.currency)) })
    .click();
  await page.waitForURL((url) => url.origin === STRIPE_CHECKOUT_ORIGIN);
  expect(orderPosts.count).toBe(1);
  expect(paymentPosts.count).toBe(1);
});

test('should hide warning after cancelling the order and not show it on another order', async ({
  page,
}) => {
  await stubEstimatePrice(page, LOW_ESTIMATE_PRICE);
  await openFilledCheckout(page);
  const orderCapture = await capturePostBody(page, ORDERS_API_PATHS.ORDERS);
  await submitCheckoutButton(page).click();
  const created = createdOrderSchema.parse(await orderCapture.body);
  await page.waitForURL(`**${getOrderPath(created.orderId)}`);
  await expect(page.getByText(PAYMENT_TEXTS.PRICE_CHANGED_TITLE)).toBeVisible();
  await page.getByRole('button', { name: PAYMENT_TEXTS.CANCEL }).click();
  await page.getByRole('dialog').getByRole('button', { name: CANCEL_TEXTS.CONFIRM }).click();
  await expect(page.getByText(PAYMENT_TEXTS.PRICE_CHANGED_TITLE)).toBeHidden();

  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await stubStripeCheckout(page);
  await openFilledCheckout(page, false);
  const nextCapture = await capturePostBody(page, ORDERS_API_PATHS.ORDERS);
  await submitCheckoutButton(page).click();
  const nextOrder = createdOrderSchema.parse(await nextCapture.body);
  await page.waitForURL((url) => url.origin === STRIPE_CHECKOUT_ORIGIN);
  await page.goto(getOrderPath(nextOrder.orderId));
  await expect(page.getByText(PAYMENT_TEXTS.SECTION)).toBeVisible();
  await expect(page.getByText(PAYMENT_TEXTS.PRICE_CHANGED_TITLE)).toBeHidden();
});
