import { expect, test } from '@playwright/test';
import { ORDER_STATUS } from '../../src/shared/api/endpoints/order';
import { PAYMENT_REFUND_STATUS, PAYMENT_STATUS } from '../../src/shared/api/endpoints/payment';
import { LIVE_ORDER_ID, stubLiveOrder } from '../support/live-order';
import { buildTestOrderDetails } from '../support/order-details';
import {
  cancelledOrder,
  MANAGER_ORDER_ID,
  stubManagerOrder,
} from '../support/manager/manager-order';

const ORDER_URL = new RegExp(`/api/orders/${LIVE_ORDER_ID}$`);

const CLIENT_CASES = [
  {
    name: 'awaiting confirmation',
    payment: {
      status: PAYMENT_STATUS.PAID,
      amountUsd: 3.1,
      refundStatus: null,
      refundRequiresReview: false,
      refundedAt: null,
    },
    statusText: 'Возврат средств ожидает подтверждения.',
    panelText: 'Возврат ожидает подтверждения',
  },
  {
    name: 'processing',
    payment: {
      status: PAYMENT_STATUS.PAID,
      amountUsd: 3.1,
      refundStatus: PAYMENT_REFUND_STATUS.PENDING,
      refundRequiresReview: false,
      refundedAt: null,
    },
    statusText: 'Возврат средств обрабатывается.',
    panelText: 'Возврат обрабатывается',
  },
  {
    name: 'requires_action',
    payment: {
      status: PAYMENT_STATUS.PAID,
      amountUsd: 3.1,
      refundStatus: PAYMENT_REFUND_STATUS.REQUIRES_ACTION,
      refundRequiresReview: false,
      refundedAt: null,
    },
    statusText:
      'Для завершения возврата средств требуется дополнительное подтверждение. Обратитесь в поддержку.',
    panelText: 'Требуется действие по возврату',
  },
  {
    name: 'failed',
    payment: {
      status: PAYMENT_STATUS.PAID,
      amountUsd: 3.1,
      refundStatus: PAYMENT_REFUND_STATUS.FAILED,
      refundRequiresReview: true,
      refundedAt: null,
    },
    statusText: 'Не удалось выполнить возврат средств. Обратитесь в поддержку.',
    panelText: 'Ошибка возврата',
  },
  {
    name: 'confirmed',
    payment: {
      status: PAYMENT_STATUS.REFUNDED,
      amountUsd: 3.1,
      refundStatus: PAYMENT_REFUND_STATUS.SUCCEEDED,
      refundRequiresReview: false,
      refundedAt: '2026-12-10T10:15:00Z',
    },
    statusText: 'Возврат средств выполнен.',
    panelText: 'Возврат средств выполнен',
  },
] as const;

for (const scenario of CLIENT_CASES) {
  test(`should show truthful client status and panel for ${scenario.name} refund`, async ({
    page,
  }) => {
    const live = await stubLiveOrder(page);
    live.status = ORDER_STATUS.CANCELLED;

    await page.route(ORDER_URL, (route) =>
      route.fulfill({
        json: {
          ...buildTestOrderDetails(LIVE_ORDER_ID, ORDER_STATUS.CANCELLED),
          cancelledBy: 'system',
          payment: scenario.payment,
        },
      }),
    );

    await page.goto(`/orders/${LIVE_ORDER_ID}`);
    await expect(page.getByRole('heading', { name: 'Заказ отменён' })).toBeVisible();
    await expect(page.getByText(scenario.statusText, { exact: true })).toBeVisible();
    await expect(
      page.getByRole('complementary', { name: 'Оплата' }).getByText(scenario.panelText),
    ).toBeVisible();
  });
}

test('should show manager payment panel refund review hint when refund fails', async ({ page }) => {
  const base = cancelledOrder();
  await stubManagerOrder(page, {
    ...base,
    payment: {
      state: 'paid',
      paidAt: base.payment.paidAt,
      refundedAt: null,
      refundStatus: PAYMENT_REFUND_STATUS.FAILED,
      refundRequiresReview: true,
      refundFailureCode: 'expired_or_canceled_card',
    },
  });

  await page.goto(`/manager/orders/${MANAGER_ORDER_ID}`);
  const panel = page.getByRole('region', { name: 'Оплата' });
  await expect(panel.getByText('Ошибка возврата')).toBeVisible();
  await expect(
    panel.getByText('Не удалось выполнить возврат. Проверьте платёж в Stripe.'),
  ).toBeVisible();
  await expect(panel.getByText('expired_or_canceled_card')).toHaveCount(0);
});
