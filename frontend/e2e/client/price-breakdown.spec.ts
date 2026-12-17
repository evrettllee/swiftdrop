import { expect, type Page, test } from '@playwright/test';
import { PRICE_TEXTS } from '../../src/entities/price/config/texts';
import { PACKAGE_FIELD } from '../../src/features/package-form/config/package';
import { PACKAGE_TEXTS } from '../../src/features/package-form/config/texts';
import { PRICING_API_PATHS } from '../../src/features/estimate-price/config/estimate';
import { CHECKOUT_TEXTS } from '../../src/pages/checkout/config/texts';
import { LANDING_TEXTS } from '../../src/pages/landing/config/texts';
import { ORDERS_API_PATHS } from '../../src/shared/api/endpoints/order';
import { API_BASE_PATH, HTTP_METHOD } from '../../src/shared/api/request-config';
import { ROUTE_POINT, ROUTE_POINT_LABELS } from '../../src/shared/config/route-point';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import {
  chooseAddress,
  fillCheckout,
  fillPackage,
  TEST_ORDER,
  TEST_PACKAGE,
} from '../support/client/checkout';
import { countPosts, stubEstimatePrice } from '../support/client/checkout-price';
import { registerClient } from '../support/client/client';
import { stubMapbox, TEST_ADDRESSES } from '../support/mapbox';

async function toggleBreakdown(container: Page | ReturnType<Page['getByRole']>) {
  return container.getByRole('button', { name: PRICE_TEXTS.BREAKDOWN_TOGGLE });
}

test('should show collapsible delivery breakdown on landing calculator across package scenarios', async ({
  page,
}) => {
  await stubMapbox(page);
  await page.goto(APP_ROUTES.HOME);

  const calculator = page.getByRole('region', { name: LANDING_TEXTS.CALC_TITLE });
  await chooseAddress(
    calculator.getByRole('combobox', { name: ROUTE_POINT_LABELS[ROUTE_POINT.PICKUP], exact: true }),
    calculator,
    TEST_ADDRESSES.SVERDLOVA,
  );
  await chooseAddress(
    calculator.getByRole('combobox', {
      name: ROUTE_POINT_LABELS[ROUTE_POINT.DELIVERY],
      exact: true,
    }),
    calculator,
    TEST_ADDRESSES.PRITYTSKOGO,
  );
  await fillPackage(calculator, TEST_PACKAGE);

  const region = calculator.getByRole('region', { name: PRICE_TEXTS.BREAKDOWN_TOGGLE });
  const disclosure = await toggleBreakdown(calculator);
  await expect(disclosure).toBeVisible();
  await expect(disclosure).toHaveAttribute('aria-expanded', 'false');
  await expect(region).toBeHidden();

  await disclosure.focus();
  await disclosure.press('Enter');
  await expect(disclosure).toHaveAttribute('aria-expanded', 'true');
  await expect(region).toBeVisible();
  await expect(region.getByText(PRICE_TEXTS.FRAGILE)).toBeVisible();
  await expect(region.getByText(PRICE_TEXTS.MINIMUM_ADJUSTMENT)).toBeHidden();
  await expect(region.getByText(/Повышенный спрос/)).toBeHidden();
  await expect(region.getByText(PRICE_TEXTS.BREAKDOWN_NOTE)).toBeVisible();

  await calculator.getByLabel(PACKAGE_TEXTS.WEIGHT, { exact: true }).fill('20');
  await expect(region.getByText(/Легковой · ×1,3/)).toBeVisible();
  await expect(region.getByText(PRICE_TEXTS.FRAGILE)).toBeVisible();

  await disclosure.press('Space');
  await expect(disclosure).toHaveAttribute('aria-expanded', 'false');
  await expect(region).toBeHidden();
});

test('should toggle breakdown on checkout without submitting and suspend stale data on loading or error', async ({
  page,
}) => {
  await stubMapbox(page);
  await registerClient(page.request);
  await page.goto(APP_ROUTES.ORDER_NEW);
  await fillCheckout(page, TEST_ORDER);

  const summary = page.getByRole('complementary', { name: CHECKOUT_TEXTS.SECTION_SUMMARY });
  const orderPosts = await countPosts(page, ORDERS_API_PATHS.ORDERS);
  const disclosure = await toggleBreakdown(summary);

  await expect(disclosure).toBeVisible();
  await expect(disclosure).toHaveAttribute('aria-expanded', 'false');
  await disclosure.click();
  await expect(disclosure).toHaveAttribute('aria-expanded', 'true');
  await expect(summary.getByText(PRICE_TEXTS.FRAGILE)).toBeVisible();
  expect(orderPosts.count).toBe(0);

  let releaseEstimate: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    releaseEstimate = resolve;
  });

  await page.route(
    (url) => url.pathname === `${API_BASE_PATH}${PRICING_API_PATHS.ESTIMATES}`,
    async (route) => {
      if (route.request().method() !== HTTP_METHOD.POST) return route.fallback();
      await gate;
      return route.fulfill({ status: 422, json: { message: 'Вес вне тарифа' } });
    },
  );

  await page.getByLabel(PACKAGE_TEXTS.WEIGHT, { exact: true }).fill('0,5');
  await expect(summary.getByText(PRICE_TEXTS.BREAKDOWN_NOTE)).toBeHidden();
  expect(orderPosts.count).toBe(0);

  releaseEstimate?.();
  await expect(summary.getByText('Вес вне тарифа')).toBeVisible();
  await expect(summary.getByText(PRICE_TEXTS.BREAKDOWN_NOTE)).toBeHidden();

  await page.unroute((url) => url.pathname === `${API_BASE_PATH}${PRICING_API_PATHS.ESTIMATES}`);
  await stubEstimatePrice(page, 5, {
    distanceAmount: 1,
    weightAmount: 0.25,
    weightKg: 0.5,
    minimumAdjustmentAmount: 3.75,
  });
  await page
    .getByLabel(PACKAGE_TEXTS.WEIGHT, { exact: true })
    .fill(TEST_PACKAGE[PACKAGE_FIELD.WEIGHT]);
  await expect(summary.getByText('5,00 BYN').first()).toBeVisible();
  await expect(summary.getByText(PRICE_TEXTS.MINIMUM_ADJUSTMENT)).toBeVisible();
  await expect(summary.getByText('3,75 BYN')).toBeVisible();
});
