import { expect, test } from '@playwright/test';
import { ORDER_STATUS } from '../../src/shared/api/endpoints/order';
import { stubOrderActions } from '../support/manager/manager-actions';
import {
  awaitingOrder,
  MANAGER_ORDER_ID,
  moderationOrder,
  pushOrderEvent,
  stubManagerOrder,
} from '../support/manager/manager-order';
import { buildOrder, FIRST_ORDER_ID, stubManagerOrders } from '../support/manager/manager-orders';

const ORDER_PATH = `/manager/orders/${MANAGER_ORDER_ID}`;
const LIST_URL = /\/api\/manager\/orders(\?.*)?$/;

test('should distinguish awaiting_confirmation and manual assignment in attention queue', async ({
  page,
}) => {
  await stubManagerOrders(page);
  const items = [
    buildOrder(0, ORDER_STATUS.AWAITING_CONFIRMATION),
    buildOrder(1, ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT),
  ];

  await page.route(LIST_URL, (route) => {
    const cursor = new URL(route.request().url()).searchParams.get('cursor');
    return route.fulfill({
      json:
        cursor === null
          ? { items, total: 2, page: 1, limit: 20, until: items[0].id }
          : { items, nextCursor: null, total: 2 },
    });
  });

  await page.goto('/manager/orders?status=attention');
  const confirmRow = page.getByRole('row').filter({ hasText: `№${FIRST_ORDER_ID}` });
  const assignRow = page.getByRole('row').filter({ hasText: `№${FIRST_ORDER_ID - 1}` });
  await expect(confirmRow.getByText('Ожидает подтверждения')).toBeVisible();
  await expect(confirmRow.getByRole('button', { name: 'Подтвердить' })).toBeVisible();
  await expect(assignRow.getByText('Ждёт назначения')).toBeVisible();
  await expect(assignRow.getByRole('button', { name: 'Назначить' })).toBeVisible();

  await page.getByRole('button', { name: `Действия с заказом №${FIRST_ORDER_ID}` }).click();
  const menu = page.getByRole('menu', { name: `Действия с заказом №${FIRST_ORDER_ID}` });
  await expect(menu.getByRole('menuitem')).toHaveText([
    'Открыть заказ',
    'Подтвердить заказ',
    'Отклонить заказ',
  ]);
});

test('should confirm and reject orders in moderation details with reason validation', async ({
  page,
}) => {
  const actions = await stubOrderActions(page);
  const stub = await stubManagerOrder(page, moderationOrder());
  await page.goto(ORDER_PATH);

  await expect(page.getByText('Заказ оплачен и требует подтверждения')).toBeVisible();
  await page.getByRole('button', { name: 'Подтвердить заказ' }).click();
  const confirmDialog = page.getByRole('dialog');
  await expect(confirmDialog).toContainText(`Подтвердить заказ №${MANAGER_ORDER_ID}?`);
  await confirmDialog.getByRole('button', { name: 'Подтвердить заказ' }).click();
  await expect
    .poll(() => actions.posts.at(-1))
    .toEqual({
      orderId: MANAGER_ORDER_ID,
      action: 'confirm',
      body: null,
    });

  stub.order = moderationOrder();
  await page.goto(ORDER_PATH);
  await page.getByRole('button', { name: 'Отклонить заказ' }).click();
  const rejectDialog = page.getByRole('dialog');
  await rejectDialog.getByRole('button', { name: 'Отклонить заказ' }).click();
  await expect(rejectDialog.getByText('Укажите причину отклонения')).toBeVisible();

  await rejectDialog.getByLabel(/Причина отклонения/).fill('Запрещённый груз');
  await rejectDialog.getByRole('button', { name: 'Отклонить заказ' }).click();
  await expect
    .poll(() => actions.posts.at(-1))
    .toEqual({
      orderId: MANAGER_ORDER_ID,
      action: 'reject',
      body: { reason: 'Запрещённый груз' },
    });
});

test('should prevent duplicate confirm submit while pending and handle moderation timeout or live invalidation', async ({
  page,
}) => {
  const actions = await stubOrderActions(page);
  const stub = await stubManagerOrder(page, moderationOrder());
  await page.goto(ORDER_PATH);

  let releaseConfirm: () => void = () => undefined;
  actions.hold = new Promise<void>((resolve) => {
    releaseConfirm = resolve;
  });
  actions.failures.push({
    status: 409,
    body: { code: 'MODERATION_DEADLINE_EXPIRED', message: 'expired' },
  });

  await page.getByRole('button', { name: 'Подтвердить заказ' }).click();
  const dialog = page.getByRole('dialog');
  const submit = dialog.getByRole('button', { name: 'Подтвердить заказ' });
  await submit.click();
  await expect(submit).toBeDisabled();
  await submit.evaluate((button) => {
    if (!(button instanceof HTMLButtonElement)) {
      throw new TypeError(`Expected HTMLButtonElement, got ${button.tagName}`);
    }
    button.click();
  });
  expect(actions.posts).toHaveLength(1);

  releaseConfirm();
  await expect(dialog.getByRole('alert')).toContainText('Время на подтверждение заказа истекло');

  await dialog.getByRole('button', { name: 'Обновить' }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: 'Подтвердить заказ' }).click();
  stub.order = awaitingOrder();
  pushOrderEvent(stub, MANAGER_ORDER_ID);
  await expect(dialog.getByRole('alert')).toContainText('Заказ уже изменился');
  await expect(dialog.getByRole('button', { name: 'Подтвердить заказ' })).toBeDisabled();
});
