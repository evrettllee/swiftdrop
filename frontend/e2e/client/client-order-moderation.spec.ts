import { expect, type Page, test } from '@playwright/test';
import { ORDER_CANCELLED_BY, ORDER_STATUS } from '../../src/shared/api/endpoints/order';
import { PAYMENT_REFUND_STATUS, PAYMENT_STATUS } from '../../src/shared/api/endpoints/payment';
import { FIXED_NOW, fromFixedNow, resolvePageNow, runClockFromFixedNow } from '../support/clock';
import { LIVE_ORDER_ID, type LiveOrder, pushStatus, stubLiveOrder } from '../support/live-order';
import { buildTestOrderDetails } from '../support/order-details';

const ORDER_URL = new RegExp(`/api/orders/${LIVE_ORDER_ID}$`);
const CANCEL_URL = new RegExp(`/api/orders/${LIVE_ORDER_ID}/cancel$`);
const MODERATION_WINDOW_MS = 125_000;

type ModerationState = { expiresAt: string | null; rejectionReason: string | null };

async function stubModerationOrder(
  page: Page,
  live: LiveOrder,
  state: ModerationState,
): Promise<void> {
  await page.route(ORDER_URL, async (route) => {
    const now = await resolvePageNow(page);

    return route.fulfill({
      json: {
        ...buildTestOrderDetails(LIVE_ORDER_ID, live.status, now),
        createdAt: fromFixedNow(-60_000).toISOString(),
        paidAt: fromFixedNow(-30_000).toISOString(),
        serverNow: now.toISOString(),
        confirmationExpiresAt: state.expiresAt,
        cancelledBy: live.cancelledBy,
        rejectionReason: state.rejectionReason,
        payment: {
          status: PAYMENT_STATUS.PAID,
          amountUsd: 3.1,
          refundStatus:
            state.rejectionReason === null && live.status !== ORDER_STATUS.CANCELLED
              ? null
              : PAYMENT_REFUND_STATUS.PENDING,
          refundRequiresReview: false,
          refundedAt: null,
        },
      },
    });
  });
}

test('should render awaiting_confirmation countdown, expire cleanly, and show rejection details', async ({
  page,
}) => {
  await runClockFromFixedNow(page);
  const live = await stubLiveOrder(page);
  live.status = ORDER_STATUS.AWAITING_CONFIRMATION;
  const state: ModerationState = {
    expiresAt: fromFixedNow(MODERATION_WINDOW_MS).toISOString(),
    rejectionReason: null,
  };
  await stubModerationOrder(page, live, state);

  await page.goto(`/orders/${LIVE_ORDER_ID}?payment=success`);
  await expect(
    page.getByRole('heading', { name: 'Заказ оплачен и ожидает подтверждения менеджером.' }),
  ).toBeVisible();
  await expect(
    page.getByText(/До подтверждения: 02:0[0-5]|До подтверждения: 01:5\d/),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Отменить заказ' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Оплатить/ })).toHaveCount(0);

  const currentMs = await page.evaluate(() => Date.now());
  const msPastWindow = FIXED_NOW.getTime() + MODERATION_WINDOW_MS - currentMs + 1_000;
  await page.clock.runFor(msPastWindow);
  await expect(page.getByRole('heading', { name: 'Время подтверждения истекло' })).toBeVisible();
  await expect(page.getByText(/До подтверждения:/)).toHaveCount(0);

  state.expiresAt = null;
  state.rejectionReason = 'Хрупкий груз не упакован.';
  pushStatus(live, LIVE_ORDER_ID, ORDER_STATUS.REJECTED);

  await expect(page.getByRole('heading', { name: 'Заказ отклонён' })).toBeVisible();
  await expect(page.getByText(/Хрупкий груз не упакован\./)).toBeVisible();
  await expect(page.getByText(/Возврат средств обрабатывается\./)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Отменить заказ' })).toHaveCount(0);
});

test('should restore awaiting_confirmation on reload and allow client cancellation with refund', async ({
  page,
}) => {
  await runClockFromFixedNow(page);
  const live = await stubLiveOrder(page);
  live.status = ORDER_STATUS.AWAITING_CONFIRMATION;
  const state: ModerationState = {
    expiresAt: fromFixedNow(MODERATION_WINDOW_MS).toISOString(),
    rejectionReason: null,
  };
  await stubModerationOrder(page, live, state);
  await page.route(CANCEL_URL, (route) => {
    live.status = ORDER_STATUS.CANCELLED;
    live.cancelledBy = ORDER_CANCELLED_BY.CLIENT;
    state.expiresAt = null;

    return route.fulfill({ json: { orderId: LIVE_ORDER_ID, status: ORDER_STATUS.CANCELLED } });
  });

  await page.goto(`/orders/${LIVE_ORDER_ID}?payment=success`);
  await page.reload();
  await expect(
    page.getByText(/До подтверждения: 02:0[0-5]|До подтверждения: 01:5\d/),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Отменить заказ' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('9,23 BYN');
  await dialog.getByRole('button', { name: 'Отменить заказ' }).click();

  await expect(page.getByRole('heading', { name: 'Заказ отменён' })).toBeVisible();
  await expect(page.getByText('Возврат средств обрабатывается.')).toBeVisible();
});
