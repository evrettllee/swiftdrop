import { type Browser, expect, type Page } from '@playwright/test';
import { ORDER_STATUS } from '../../../src/shared/api/endpoints/order';
import {
  API_BASE_PATH,
  CSRF_HEADER_NAME,
  CSRF_HEADER_VALUE,
} from '../../../src/shared/api/request-config';
import { MANAGER_ORDERS_API_PATHS } from '../../../src/shared/staff-api/manager-orders';
import { MANAGER_STORAGE_STATE_PATH } from '../stand';

const MODERATION_CONFIRM_PATH = (orderId: number) =>
  `${API_BASE_PATH}${MANAGER_ORDERS_API_PATHS.ORDERS}/${orderId}/confirm`;
const SEARCH_HEADING = 'Ищем курьера';
const MODERATION_HEADING = 'Заказ оплачен и ожидает подтверждения менеджером.';

export async function confirmStandOrder(browser: Browser, orderId: number): Promise<void> {
  const context = await browser.newContext({ storageState: MANAGER_STORAGE_STATE_PATH });

  try {
    const response = await context.request.post(MODERATION_CONFIRM_PATH(orderId), {
      headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE },
    });

    expect(response.ok()).toBe(true);
    await expect(response.json()).resolves.toMatchObject({
      orderId,
      status: ORDER_STATUS.CONFIRMED,
    });
  } finally {
    await context.close();
  }
}

export async function confirmOrderAndAwaitSearch(
  browser: Browser,
  clientPage: Page,
  orderId: number,
  timeoutMs: number,
): Promise<void> {
  await expect(clientPage.getByRole('heading', { name: MODERATION_HEADING })).toBeVisible();
  await confirmStandOrder(browser, orderId);
  await expect(clientPage.getByRole('heading', { name: SEARCH_HEADING })).toBeVisible({
    timeout: timeoutMs,
  });
}
