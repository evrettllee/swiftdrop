import { expect, type Page, test } from '@playwright/test';
import { CHAT_SENDER_ROLE } from '../../src/shared/api/endpoints/chat';
import { VEHICLE_TYPE } from '../../src/shared/api/endpoints/courier';
import { ORDER_STATUS, ORDERS_API_PATHS } from '../../src/shared/api/endpoints/order';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { createChatBackend, stubChatBackend } from '../support/chat-backend';
import { courierMessages } from '../support/client/client-chat';
import { myOrders } from '../support/client/my-orders-fixtures';
import { LIVE_ORDER_ID, openLiveOrder, stubLiveOrder } from '../support/live-order';
import { ROLE } from '../../src/shared/session/auth-user';
import { stubAppSocket } from '../support/app-socket';
import { stubSession } from '../support/stub-session';

const AUTHORIZED_SHORT_NAME = 'Дмитрий Константинович С.';
const LONG_ADDRESS_STREET = 'проспект Победителей, жилой комплекс Лазурный Берег, подъезд третий';

async function setupOrderWithLongCourier(page: Page) {
  const order = await stubLiveOrder(page);
  order.status = ORDER_STATUS.COURIER_ASSIGNED;
  const chat = createChatBackend(CHAT_SENDER_ROLE.CLIENT, courierMessages(1), true);
  await stubChatBackend(page, LIVE_ORDER_ID, chat);
  await page.route(
    `**${API_BASE_PATH}${ORDERS_API_PATHS.ORDERS}/${LIVE_ORDER_ID}/courier`,
    (route) =>
      route.fulfill({
        json: {
          deliveryCode: '4821',
          courier: {
            name: AUTHORIZED_SHORT_NAME,
            avatarUrl: null,
            ratingAverage: 4.9,
            ratingCount: 15,
            vehicle: {
              type: VEHICLE_TYPE.CAR,
              brand: 'Volkswagen',
              model: 'Transporter Long Extended',
              licensePlate: '4521 KE-7',
            },
            phone: '+375291234567',
          },
        },
      }),
  );
  return order;
}

test('should show tooltip with exact authorized name on truncated Quick View trigger and close on click', async ({
  page,
}) => {
  await page.setViewportSize({ width: 420, height: 800 });
  const order = await setupOrderWithLongCourier(page);
  await openLiveOrder(page, order);

  const name = page.getByText(AUTHORIZED_SHORT_NAME, { exact: true }).first();
  await expect(name).toBeVisible();
  await name.hover();
  const tooltip = page.getByRole('tooltip');
  await expect(tooltip).toHaveText(AUTHORIZED_SHORT_NAME);

  await name.click();
  await expect(tooltip).toHaveCount(0);
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.waitForTimeout(250);
  await expect(tooltip).toHaveCount(0);
});

test('should show tooltip on truncated client order address without native title and skip on touch', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await stubSession(page, ROLE.CLIENT);
  await stubAppSocket(page);
  await page.route(/\/api\/orders(\?.*)?$/, (route) => {
    const sample = myOrders()[0];
    return route.fulfill({
      json: {
        items: [
          {
            ...sample,
            pickup: { city: 'Минск', street: LONG_ADDRESS_STREET, house: '100', apartment: null },
          },
        ],
        total: 1,
        page: 1,
        limit: 20,
        until: sample.orderId,
      },
    });
  });

  await page.goto('/orders');
  const address = page.getByText(`${LONG_ADDRESS_STREET}, 100`, { exact: true });
  await expect(address).toBeVisible();
  await expect(address).not.toHaveAttribute('title', /.+/);

  await address.dispatchEvent('pointerenter', { pointerType: 'touch' });
  await page.waitForTimeout(450);
  await expect(page.getByRole('tooltip')).toHaveCount(0);

  await address.hover();
  await expect(page.getByRole('tooltip')).toHaveText(`${LONG_ADDRESS_STREET}, 100`);
});
