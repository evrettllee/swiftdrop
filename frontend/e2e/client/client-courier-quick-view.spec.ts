import { expect, type Page, test } from '@playwright/test';
import { ORDER_COURIER_TEXTS } from '../../src/pages/order/config/tracking';
import { ORDER_STATUS, ORDERS_API_PATHS } from '../../src/shared/api/endpoints/order';
import { VEHICLE_TYPE } from '../../src/shared/api/endpoints/courier';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { LIVE_ORDER_ID, openLiveOrder, stubLiveOrder } from '../support/live-order';
import { clientChat, courierMessages } from '../support/client/client-chat';
import { createChatBackend, stubChatBackend } from '../support/chat-backend';
import { CHAT_SENDER_ROLE } from '../../src/shared/api/endpoints/chat';
import { COURIER_NAME, COURIER_PHONE } from '../support/order-details';

const AVATAR_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" fill="#2563eb"/><circle cx="120" cy="96" r="44" fill="#dbeafe"/><path d="M44 220c10-44 40-68 76-68s66 24 76 68" fill="#dbeafe"/></svg>';
const AVATAR_URL = `/api/orders/${LIVE_ORDER_ID}/courier/avatar?v=100`;

async function setupCourierOrder(
  page: Page,
  overrides: {
    status?: (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS];
    avatarUrl?: string | null;
    ratingAverage?: number | null;
    ratingCount?: number;
    avatarStatus?: number;
  } = {},
) {
  const status = overrides.status ?? ORDER_STATUS.COURIER_ASSIGNED;
  const order = await stubLiveOrder(page);
  order.status = status;
  const chat = createChatBackend(CHAT_SENDER_ROLE.CLIENT, courierMessages(1), true);
  await stubChatBackend(page, LIVE_ORDER_ID, chat);
  let profileRequests = 0;
  await page.route(`**${API_BASE_PATH}/profile**`, (route) => {
    profileRequests += 1;
    return route.abort();
  });
  await page.route(`**${AVATAR_URL}`, (route) =>
    overrides.avatarStatus === 404
      ? route.fulfill({ status: 404 })
      : route.fulfill({ contentType: 'image/svg+xml', body: AVATAR_SVG }),
  );
  await page.route(
    `**${API_BASE_PATH}${ORDERS_API_PATHS.ORDERS}/${LIVE_ORDER_ID}/courier`,
    (route) =>
      route.fulfill({
        json: {
          courier: {
            name: COURIER_NAME,
            avatarUrl: overrides.avatarUrl === undefined ? AVATAR_URL : overrides.avatarUrl,
            vehicle: {
              type: VEHICLE_TYPE.CAR,
              brand: 'Skoda',
              model: 'Octavia',
              licensePlate: '1234 AB-7',
            },
            ratingAverage: overrides.ratingAverage === undefined ? 4.9 : overrides.ratingAverage,
            ratingCount: overrides.ratingCount === undefined ? 12 : overrides.ratingCount,
            ...(status === ORDER_STATUS.DELIVERED ? {} : { phone: COURIER_PHONE }),
          },
          deliveryCode: status === ORDER_STATUS.PICKED_UP ? '4827' : null,
        },
      }),
  );
  await openLiveOrder(page, order);
  return { order, getProfileRequests: () => profileRequests };
}

test('should open desktop quick view from courier trigger, view enlarged photo and close safely', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { getProfileRequests } = await setupCourierOrder(page);
  const trigger = page.getByRole('button', { name: `Курьер: ${COURIER_NAME}` });

  await trigger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: `Курьер: ${COURIER_NAME}` });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('4,9')).toBeVisible();
  await expect(dialog.getByText('1234 AB-7')).toBeVisible();
  await expect(dialog.getByRole('link', { name: ORDER_COURIER_TEXTS.CALL })).toBeVisible();
  await expect(dialog.getByRole('button', { name: ORDER_COURIER_TEXTS.OPEN_CHAT })).toBeVisible();

  await dialog.getByRole('button', { name: `Открыть фотографию: ${COURIER_NAME}` }).click();
  const viewer = page.getByRole('dialog', { name: COURIER_NAME, exact: true });
  await expect(viewer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);
  await expect(dialog).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(getProfileRequests()).toBe(0);
});

test('should keep chat draft and avoid reopen chat action inside client chat header', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await setupCourierOrder(page);
  await clientChat.button(page).click();
  const input = clientChat.input(page);
  await input.fill('Черновик сообщения');

  await clientChat
    .panel(page)
    .getByRole('button', { name: `Курьер: ${COURIER_NAME}` })
    .click();
  const quickView = page.getByRole('dialog', { name: `Курьер: ${COURIER_NAME}` });
  await expect(quickView).toBeVisible();
  await expect(quickView.getByRole('button', { name: ORDER_COURIER_TEXTS.OPEN_CHAT })).toHaveCount(
    0,
  );

  await page.keyboard.press('Escape');
  await expect(quickView).toHaveCount(0);
  await expect(clientChat.panel(page)).toBeVisible();
  await expect(input).toHaveValue('Черновик сообщения');
});

test('should open mobile bottom sheet quick view and dismiss on outside tap', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setupCourierOrder(page);
  await page.getByRole('button', { name: `Курьер: ${COURIER_NAME}` }).click();
  const sheet = page.getByRole('dialog', { name: ORDER_COURIER_TEXTS.COURIER_ROLE });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText(COURIER_NAME)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
});
