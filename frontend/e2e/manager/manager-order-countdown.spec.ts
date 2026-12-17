import { expect, test } from '@playwright/test';
import { ORDER_STATUS } from '../../src/shared/api/endpoints/order';
import { FIXED_NOW, fromFixedNow, runClockFromFixedNow } from '../support/clock';
import { SOCKET_EVENT_BATCH_DELAY_MS } from '../../src/shared/realtime/event-batch';
import {
  awaitingOrder,
  MANAGER_ORDER_ID,
  pushOrderEvent,
  stubManagerOrder,
} from '../support/manager/manager-order';

const ORDER_PATH = `/manager/orders/${MANAGER_ORDER_ID}`;
const AUTO_WINDOW_MS = 45_000;
const ABSOLUTE_WINDOW_MS = 645_000;

test('should display dual manager countdowns on confirmed, hide auto-search past 10m with open offer, and transition to manual and expiry', async ({
  page,
}) => {
  await runClockFromFixedNow(page);
  const base = awaitingOrder();
  const orderStub = await stubManagerOrder(page, {
    ...base,
    status: ORDER_STATUS.CONFIRMED,
    offers: [
      {
        round: 1,
        courier: { id: 1, name: 'Дмитрий Соколов', vehicleType: 'car' },
        status: 'pending',
        pickupEtaSec: 300,
        offeredAt: fromFixedNow(-10_000).toISOString(),
        respondedAt: null,
      },
    ],
    autoSearchEndsAt: fromFixedNow(AUTO_WINDOW_MS).toISOString(),
    assignmentExpiresAt: fromFixedNow(ABSOLUTE_WINDOW_MS).toISOString(),
    actions: {
      canConfirm: false,
      canReject: false,
      canAssign: true,
      canReassign: false,
      canRestartAutoAssign: true,
      canCancel: true,
    },
    actionsExpireAt: fromFixedNow(AUTO_WINDOW_MS).toISOString(),
  });

  await page.goto(ORDER_PATH);
  await expect(page.getByRole('heading', { name: 'Автоматический поиск курьера' })).toBeVisible();
  await expect(page.getByText(/До окончания автоматического поиска: 00:[234]\d/)).toBeVisible();
  await expect(page.getByText(/До автоматической отмены: 10:[234]\d/)).toBeVisible();
  await expect(page.getByText('Ждём ответ: Дмитрий Соколов.')).toBeVisible();

  await page.clock.pauseAt(fromFixedNow(AUTO_WINDOW_MS + 1_000));
  await expect(page.getByText(/До окончания автоматического поиска:/)).toHaveCount(0);
  await expect(page.getByText('До автоматической отмены: 09:59')).toBeVisible();
  await expect(page.getByText('Ждём ответ: Дмитрий Соколов.')).toBeVisible();

  orderStub.order = {
    ...base,
    status: ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT,
    autoSearchEndsAt: null,
    assignmentExpiresAt: fromFixedNow(ABSOLUTE_WINDOW_MS).toISOString(),
    actions: {
      canConfirm: false,
      canReject: false,
      canAssign: true,
      canReassign: false,
      canRestartAutoAssign: false,
      canCancel: true,
    },
    actionsExpireAt: fromFixedNow(ABSOLUTE_WINDOW_MS).toISOString(),
  };
  const requestsBeforeTransition = orderStub.orderRequests.length;
  pushOrderEvent(orderStub, MANAGER_ORDER_ID);
  await expect
    .poll(async () => {
      await page.clock.runFor(SOCKET_EVENT_BATCH_DELAY_MS / 2);
      return orderStub.orderRequests.length;
    })
    .toBeGreaterThan(requestsBeforeTransition);

  await expect(page.getByRole('heading', { name: 'Требуется назначить курьера' })).toBeVisible();
  await expect(page.getByText('До автоматической отмены: 09:59')).toBeVisible();
});

test('should show expired awaiting confirmation state for manager past absolute deadline', async ({
  page,
}) => {
  await runClockFromFixedNow(page);
  await stubManagerOrder(page, {
    ...awaitingOrder(),
    status: ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT,
    autoSearchEndsAt: null,
    assignmentExpiresAt: fromFixedNow(AUTO_WINDOW_MS).toISOString(),
    actionsExpireAt: fromFixedNow(AUTO_WINDOW_MS).toISOString(),
  });

  await page.goto(ORDER_PATH);
  await expect(page.getByText(/До автоматической отмены: 00:[234]\d/)).toBeVisible();

  const currentMs = await page.evaluate(() => Date.now());
  const msToTwoSeconds = FIXED_NOW.getTime() + AUTO_WINDOW_MS - currentMs - 2_000;
  await page.clock.runFor(msToTwoSeconds);
  await expect(page.getByText('До автоматической отмены: 00:02')).toBeVisible();
  await expect(page.getByText('До автоматической отмены: 00:02')).toHaveClass(/text-danger/);

  await page.clock.runFor(3_000);
  await expect(page.getByRole('heading', { name: 'Время поиска истекло' })).toBeVisible();
  await expect(page.getByText('Обновляем статус заказа.')).toBeVisible();
  await expect(page.getByText(/До автоматической отмены:/)).toHaveCount(0);
});
