import { expect, test } from '@playwright/test';
import { ORDER_STATUS } from '../../src/shared/api/endpoints/order';
import { PAYMENT_STATUS } from '../../src/shared/api/endpoints/payment';
import { FIXED_NOW, fromFixedNow, resolvePageNow, runClockFromFixedNow } from '../support/clock';
import { LIVE_ORDER_ID, pushStatus, stubLiveOrder } from '../support/live-order';
import { buildTestOrderDetails } from '../support/order-details';

const ORDER_URL = new RegExp(`/api/orders/${LIVE_ORDER_ID}$`);
const INITIAL_WINDOW_MS = 220_000;

test('should tick client search countdown, escalate urgency, show expired state, and settle to cancelled', async ({
  page,
}) => {
  await runClockFromFixedNow(page);
  const live = await stubLiveOrder(page);
  let assignmentExpiresAt: string | null = fromFixedNow(INITIAL_WINDOW_MS).toISOString();
  let requests = 0;

  await page.route(ORDER_URL, async (route) => {
    const now = await resolvePageNow(page);
    requests += 1;

    return route.fulfill({
      json: {
        ...buildTestOrderDetails(LIVE_ORDER_ID, live.status, now),
        createdAt: fromFixedNow(-16 * 60_000).toISOString(),
        serverNow: now.toISOString(),
        assignmentExpiresAt,
        cancelledBy: live.cancelledBy,
        cancelReason:
          live.status === ORDER_STATUS.CANCELLED
            ? 'Не удалось найти свободного курьера за отведённое время.'
            : null,
        payment: { status: PAYMENT_STATUS.REFUNDED, amountUsd: 3.1 },
      },
    });
  });

  await page.goto(`/orders/${LIVE_ORDER_ID}`);
  await expect(page.getByRole('heading', { name: 'Ищем курьера' })).toBeVisible();
  const countdown = page.getByText(/До автоматической отмены: 03:\d{2}/);
  await expect(countdown).toBeVisible();
  await expect(countdown).not.toHaveClass(/text-warning|text-danger/);
  await expect(
    page.getByText('Если курьер не найдётся, заказ будет отменён, а деньги возвращены.'),
  ).toBeVisible();

  const currentMs = await page.evaluate(() => Date.now());
  const msToThreeMinutes = FIXED_NOW.getTime() + INITIAL_WINDOW_MS - currentMs - 180_000;
  await page.clock.runFor(msToThreeMinutes);
  await expect(page.getByText('До автоматической отмены: 03:00')).toBeVisible();
  await expect(page.getByText('До автоматической отмены: 03:00')).toHaveClass(/text-warning/);

  await page.clock.runFor(120_000);
  await expect(page.getByText('До автоматической отмены: 01:00')).toBeVisible();
  await expect(page.getByText('До автоматической отмены: 01:00')).toHaveClass(/text-danger/);

  const beforeExpireRequests = requests;
  await page.clock.runFor(61_000);
  await expect(page.getByRole('heading', { name: 'Время поиска истекло' })).toBeVisible();
  await expect(page.getByText('Обновляем статус заказа.')).toBeVisible();
  await expect(page.getByText(/До автоматической отмены:/)).toHaveCount(0);
  await expect.poll(() => requests).toBeGreaterThan(beforeExpireRequests);

  live.status = ORDER_STATUS.CANCELLED;
  live.cancelledBy = 'system';
  assignmentExpiresAt = null;
  pushStatus(live, LIVE_ORDER_ID, ORDER_STATUS.CANCELLED);

  await expect(page.getByRole('heading', { name: 'Заказ отменён' })).toBeVisible();
  await expect(
    page.getByText(
      'Не удалось найти свободного курьера за отведённое время. Возврат средств выполнен.',
    ),
  ).toBeVisible();
});

test('should show manual search title and compensate client clock skew from serverNow', async ({
  page,
}) => {
  await runClockFromFixedNow(page);
  const live = await stubLiveOrder(page);
  live.status = ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT;

  await page.route(ORDER_URL, async (route) => {
    const now = await resolvePageNow(page);

    return route.fulfill({
      json: {
        ...buildTestOrderDetails(LIVE_ORDER_ID, live.status, now),
        createdAt: fromFixedNow(-16 * 60_000).toISOString(),
        serverNow: fromFixedNow(5 * 60_000).toISOString(),
        assignmentExpiresAt: fromFixedNow(10 * 60_000).toISOString(),
      },
    });
  });

  await page.goto(`/orders/${LIVE_ORDER_ID}`);
  await expect(page.getByRole('heading', { name: 'Менеджер подбирает курьера' })).toBeVisible();
  await expect(
    page.getByText(/До автоматической отмены: 04:5\d|До автоматической отмены: 05:00/),
  ).toBeVisible();
});
