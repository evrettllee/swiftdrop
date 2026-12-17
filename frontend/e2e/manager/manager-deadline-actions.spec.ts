import { expect, type Page, test } from '@playwright/test';
import { ORDER_STATUS } from '../../src/shared/api/endpoints/order';
import { fromFixedNow } from '../support/clock';
import { stubOrderActions } from '../support/manager/manager-actions';
import {
  awaitingOrder,
  MANAGER_ORDER_ID,
  pushOrderEvent,
  stubManagerOrder,
} from '../support/manager/manager-order';
import { buildOrder, FIRST_ORDER_ID, stubManagerOrders } from '../support/manager/manager-orders';

const ORDER_PATH = `/manager/orders/${MANAGER_ORDER_ID}`;
const LIST_URL = /\/api\/manager\/orders(\?.*)?$/;
const CANDIDATES_URL = /\/api\/manager\/orders\/(\d+)\/candidates(\?.*)?$/;
const PHONE = { width: 375, height: 812 };

async function stubExpiredManualList(page: Page): Promise<void> {
  await stubManagerOrders(page);
  const expiredOrder = {
    ...buildOrder(0, ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT),
    actions: {
      canConfirm: false,
      canReject: false,
      canAssign: false,
      canReassign: false,
      canRestartAutoAssign: false,
      canCancel: true,
    },
    actionsExpireAt: null,
  };

  await page.route(LIST_URL, (route) => {
    const cursor = new URL(route.request().url()).searchParams.get('cursor');

    return route.fulfill({
      json:
        cursor === null
          ? { items: [expiredOrder], total: 1, page: 1, limit: 20, until: expiredOrder.id }
          : { items: [expiredOrder], nextCursor: null, total: 1 },
    });
  });
}

test('should hide expired assign actions in manager list and mobile card', async ({ page }) => {
  await stubExpiredManualList(page);
  await page.goto('/manager/orders?status=attention');

  const row = page.getByRole('row').filter({ hasText: `№${FIRST_ORDER_ID}` });
  await expect(row).toBeVisible();
  await expect(row.getByRole('button', { name: 'Назначить' })).toHaveCount(0);

  await page.getByRole('button', { name: `Действия с заказом №${FIRST_ORDER_ID}` }).click();
  const menu = page.getByRole('menu', { name: `Действия с заказом №${FIRST_ORDER_ID}` });
  await expect(menu.getByRole('menuitem')).toHaveText(['Открыть заказ', 'Отменить заказ']);
  await page.keyboard.press('Escape');

  await page.setViewportSize(PHONE);
  const card = page.getByRole('article').filter({ hasText: `№${FIRST_ORDER_ID}` });
  await expect(card).toBeVisible();
  await expect(card.getByRole('button', { name: 'Назначить' })).toHaveCount(0);
});

test('should show stale alert and block submit when candidates returns 409', async ({ page }) => {
  const orderStub = await stubManagerOrder(page, {
    ...awaitingOrder(),
    actionsExpireAt: fromFixedNow(600_000).toISOString(),
  });
  await stubOrderActions(page);
  await page.route(CANDIDATES_URL, (route) =>
    route.fulfill({
      status: 409,
      json: { statusCode: 409, code: 'ORDER_NOT_ASSIGNABLE', message: 'conflict' },
    }),
  );

  await page.goto(ORDER_PATH);
  await page
    .getByRole('region', { name: 'Действия' })
    .getByRole('button', { name: 'Назначить курьера' })
    .click();

  const dialog = page.getByRole('dialog', {
    name: `Назначить курьера на заказ №${MANAGER_ORDER_ID}`,
  });
  await expect(dialog.getByRole('alert')).toContainText('Заказ уже изменился');
  await expect(dialog.getByRole('button', { name: 'Назначить', exact: true })).toBeDisabled();

  const requestsBefore = orderStub.orderRequests.length;
  await dialog.getByRole('button', { name: 'Обновить' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => orderStub.orderRequests.length).toBeGreaterThan(requestsBefore);
});

test('should invalidate an open restart dialog when live update disables restart', async ({
  page,
}) => {
  const orderStub = await stubManagerOrder(page, {
    ...awaitingOrder(),
    actions: {
      canConfirm: false,
      canReject: false,
      canAssign: true,
      canReassign: false,
      canRestartAutoAssign: true,
      canCancel: true,
    },
    actionsExpireAt: fromFixedNow(600_000).toISOString(),
  });
  await stubOrderActions(page);

  await page.goto(ORDER_PATH);
  await page
    .getByRole('region', { name: 'Действия' })
    .getByRole('button', { name: 'Запустить автоназначение' })
    .click();

  const dialog = page.getByRole('dialog', {
    name: `Запустить автоназначение для заказа №${MANAGER_ORDER_ID}?`,
  });
  await expect(dialog.getByRole('button', { name: 'Запустить автоназначение' })).toBeEnabled();

  orderStub.order = {
    ...awaitingOrder(),
    actions: {
      canConfirm: false,
      canReject: false,
      canAssign: true,
      canReassign: false,
      canRestartAutoAssign: false,
      canCancel: true,
    },
    actionsExpireAt: fromFixedNow(600_000).toISOString(),
  };
  pushOrderEvent(orderStub, MANAGER_ORDER_ID);

  await expect(dialog.getByRole('alert')).toContainText('Заказ уже изменился');
  await expect(dialog.getByRole('button', { name: 'Запустить автоназначение' })).toBeDisabled();
});
