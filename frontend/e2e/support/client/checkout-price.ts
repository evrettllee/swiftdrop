import { expect, type Page } from '@playwright/test';
import { z } from 'zod';
import { PRICE_TEXTS } from '../../../src/entities/price/config/texts';
import { PRICING_API_PATHS } from '../../../src/features/estimate-price/config/estimate';
import { CHECKOUT_TEXTS } from '../../../src/pages/checkout/config/texts';
import { API_BASE_PATH, HTTP_METHOD } from '../../../src/shared/api/request-config';
import { APP_ROUTES } from '../../../src/shared/routes/app-routes';
import { fillCheckout, TEST_ORDER } from './checkout';
import { registerClient } from './client';
import { stubMapbox } from '../mapbox';

export const ESTIMATE_CURRENCY = 'BYN';
export const ESTIMATE_DISTANCE_KM = 3.2;
export const ESTIMATE_MINUTES = 12;

export const createdOrderSchema = z.object({
  orderId: z.number(),
  price: z.number(),
  currency: z.string(),
});

export async function countPosts(page: Page, path: string): Promise<{ count: number }> {
  const counter = { count: 0 };

  await page.route(
    (url) => url.pathname === `${API_BASE_PATH}${path}`,
    async (route) => {
      if (route.request().method() === HTTP_METHOD.POST) {
        counter.count += 1;
      }
      await route.fallback();
    },
  );

  return counter;
}

export async function stubEstimatePrice(
  page: Page,
  price: number,
  breakdownOverrides: Record<string, unknown> = {},
): Promise<void> {
  await page.route(
    (url) => url.pathname === `${API_BASE_PATH}${PRICING_API_PATHS.ESTIMATES}`,
    async (route) => {
      if (route.request().method() !== HTTP_METHOD.POST) {
        await route.fallback();
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          price,
          currency: ESTIMATE_CURRENCY,
          distanceKm: ESTIMATE_DISTANCE_KM,
          estimatedMinutes: ESTIMATE_MINUTES,
          coefficient: 1,
          breakdown: {
            distanceAmount: ESTIMATE_DISTANCE_KM,
            weightAmount: Math.max(0, Number((price - ESTIMATE_DISTANCE_KM).toFixed(2))),
            weightKg: 2.5,
            fragileAmount: 0,
            vehicleType: 'foot',
            transportMultiplier: 1,
            transportAmount: 0,
            minimumAdjustmentAmount: 0,
            demandAmount: 0,
            ...breakdownOverrides,
          },
        }),
      });
    },
  );
}

export async function waitForReadySummary(page: Page): Promise<void> {
  const summary = page.getByRole('complementary', { name: CHECKOUT_TEXTS.SECTION_SUMMARY });
  await expect(summary.getByText(PRICE_TEXTS.TOTAL, { exact: true })).toBeVisible();
}

export async function openFilledCheckout(page: Page, shouldRegister = true): Promise<void> {
  await stubMapbox(page);
  if (shouldRegister) {
    await registerClient(page.request);
  }
  await page.goto(APP_ROUTES.ORDER_NEW);
  await fillCheckout(page, TEST_ORDER);
  await waitForReadySummary(page);
}

export function submitCheckoutButton(page: Page) {
  return page.getByRole('button', { name: CHECKOUT_TEXTS.SUBMIT });
}
