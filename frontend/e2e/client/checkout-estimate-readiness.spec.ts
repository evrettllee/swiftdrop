import { expect, test } from '@playwright/test';
import { PRICING_API_PATHS } from '../../src/features/estimate-price/config/estimate';
import { CHECKOUT_TEXTS } from '../../src/pages/checkout/config/texts';
import { ORDERS_API_PATHS } from '../../src/shared/api/endpoints/order';
import { PAYMENTS_API_PATHS } from '../../src/shared/api/endpoints/payment';
import { API_BASE_PATH, HTTP_METHOD } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { fillCheckout, TEST_ORDER } from '../support/client/checkout';
import { countPosts, submitCheckoutButton } from '../support/client/checkout-price';
import { registerClient } from '../support/client/client';
import { stubMapbox } from '../support/mapbox';

const ESTIMATE_ERROR_STATUS = 422;
const ESTIMATE_ERROR_MESSAGE = 'Доставка в эту зону недоступна';

test('should block unconfirmed submission during estimate loading or error and validate form fields', async ({
  page,
}) => {
  await stubMapbox(page);
  await registerClient(page.request);
  await page.goto(APP_ROUTES.ORDER_NEW);

  let releaseEstimate: (() => void) | undefined;
  const estimateGate = new Promise<void>((resolve) => {
    releaseEstimate = resolve;
  });

  await page.route(
    (url) => url.pathname === `${API_BASE_PATH}${PRICING_API_PATHS.ESTIMATES}`,
    async (route) => {
      if (route.request().method() !== HTTP_METHOD.POST) return route.fallback();
      await estimateGate;
      return route.fulfill({
        status: ESTIMATE_ERROR_STATUS,
        json: { message: ESTIMATE_ERROR_MESSAGE },
      });
    },
  );

  const orderPosts = await countPosts(page, ORDERS_API_PATHS.ORDERS);
  const paymentPosts = await countPosts(page, PAYMENTS_API_PATHS.PAYMENTS);

  await fillCheckout(page, { ...TEST_ORDER, recipient: { name: '', phone: '' } });
  await submitCheckoutButton(page).click();
  await expect(page.getByText(CHECKOUT_TEXTS.WAIT_FOR_ESTIMATE)).toBeHidden();
  expect(orderPosts.count).toBe(0);

  await page
    .getByLabel(CHECKOUT_TEXTS.RECIPIENT_NAME, { exact: true })
    .fill(TEST_ORDER.recipient.name);
  await page
    .getByLabel(CHECKOUT_TEXTS.RECIPIENT_PHONE, { exact: true })
    .fill(TEST_ORDER.recipient.phone);
  await submitCheckoutButton(page).click();
  await expect(page.getByText(CHECKOUT_TEXTS.WAIT_FOR_ESTIMATE)).toBeVisible();
  expect(orderPosts.count).toBe(0);
  expect(paymentPosts.count).toBe(0);

  releaseEstimate?.();
  await expect(page.getByText(ESTIMATE_ERROR_MESSAGE)).toBeVisible();
  await expect(page.getByText(CHECKOUT_TEXTS.WAIT_FOR_ESTIMATE)).toBeHidden();

  await submitCheckoutButton(page).click();
  expect(orderPosts.count).toBe(0);
  expect(paymentPosts.count).toBe(0);
  await expect(page).toHaveURL(new RegExp(`${APP_ROUTES.ORDER_NEW}$`));
});
