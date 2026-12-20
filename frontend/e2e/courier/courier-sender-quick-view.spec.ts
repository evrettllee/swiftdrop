import { expect, type Page, test } from '@playwright/test';
import { COURIER_CHAT_TEXTS, ORDER_TEXTS } from '../../src/pages/courier-work/config/texts';
import { ORDER_STATUS } from '../../src/shared/api/endpoints/order';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { CHAT_ORDER_ID, stubCourierChat } from '../support/courier/courier-chat';

const SENDER_AVATAR_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" fill="#0f766e"/><circle cx="120" cy="96" r="44" fill="#ccfbf1"/><path d="M44 220c10-44 40-68 76-68s66 24 76 68" fill="#ccfbf1"/></svg>';
const SENDER_AVATAR_URL = `/api/couriers/me/orders/${CHAT_ORDER_ID}/sender/avatar?v=200`;

async function openCourierWithSenderAvatar(
  page: Page,
  status: (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS],
) {
  const stub = await stubCourierChat(page, status);
  const activeOrder = stub.state.order;
  if (activeOrder === null) {
    throw new Error('Expected active courier order fixture to be initialized');
  }
  activeOrder.sender = { ...activeOrder.sender, avatarUrl: SENDER_AVATAR_URL };
  let profileRequests = 0;
  await page.route(`**${API_BASE_PATH}/profile**`, (route) => {
    profileRequests += 1;
    return route.abort();
  });
  await page.route(`**${SENDER_AVATAR_URL}`, (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: SENDER_AVATAR_SVG }),
  );
  await page.goto(APP_ROUTES.COURIER_WORK);
  return { stub, getProfileRequests: () => profileRequests };
}

test('should open client quick view for active sender and preserve chat draft', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { getProfileRequests } = await openCourierWithSenderAvatar(
    page,
    ORDER_STATUS.COURIER_ASSIGNED,
  );
  const trigger = page.getByRole('button', { name: 'Клиент: Анна Кравец' });
  await trigger.click();

  const dialog = page.getByRole('dialog', { name: 'Клиент: Анна Кравец' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('Клиент')).toBeVisible();
  await expect(dialog.getByRole('link', { name: ORDER_TEXTS.CALL_SENDER })).toBeVisible();
  await expect(dialog.getByRole('button', { name: ORDER_TEXTS.OPEN_CHAT })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  await page.getByRole('button', { name: COURIER_CHAT_TEXTS.CHAT_LABEL }).click();
  const chat = page.getByRole('dialog', { name: COURIER_CHAT_TEXTS.CHAT_LABEL });
  const composer = chat.getByRole('textbox', { name: COURIER_CHAT_TEXTS.MESSAGE_LABEL });
  await composer.fill('Черновик курьера');
  await chat.getByRole('button', { name: 'Клиент: Анна Кравец' }).click();
  await expect(dialog.getByRole('button', { name: ORDER_TEXTS.OPEN_CHAT })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(composer).toHaveValue('Черновик курьера');
  expect(getProfileRequests()).toBe(0);
});

test('should not expose quick view for delivery recipient after pickup', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCourierWithSenderAvatar(page, ORDER_STATUS.PICKED_UP);

  await expect(page.getByText('Ирина Козлова')).toBeVisible();
  await expect(page.getByRole('button', { name: /Клиент:/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Ирина Козлова/ })).toHaveCount(0);
});

test('should open mobile bottom sheet quick view for sender', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openCourierWithSenderAvatar(page, ORDER_STATUS.COURIER_ASSIGNED);
  await page.getByRole('button', { name: 'Клиент: Анна Кравец' }).click();

  const sheet = page.getByRole('dialog', { name: ORDER_TEXTS.CLIENT_ROLE });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText('Анна Кравец')).toBeVisible();
});
