import { expect, type Page, test } from '@playwright/test';
import { ORDER_COURIER_TEXTS } from '../../src/pages/order/config/tracking';
import { ORDER_STATUS, ORDERS_API_PATHS } from '../../src/shared/api/endpoints/order';
import { VEHICLE_TYPE } from '../../src/shared/api/endpoints/courier';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { SOCKET_EVENTS } from '../../src/shared/realtime/socket-events';
import { LIVE_ORDER_ID, openLiveOrder, stubLiveOrder } from '../support/live-order';
import { COURIER_NAME, COURIER_PHONE } from '../support/order-details';

async function stubCourierPayload(
  page: Page,
  getBody: () => Record<string, unknown>,
  status: (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS] = ORDER_STATUS.COURIER_ASSIGNED,
) {
  const order = await stubLiveOrder(page);
  order.status = status;
  await page.route(
    `**${API_BASE_PATH}${ORDERS_API_PATHS.ORDERS}/${LIVE_ORDER_ID}/courier`,
    (route) => route.fulfill({ json: getBody() }),
  );
  await openLiveOrder(page, order);
  return order;
}

test('should hide phone and call action after delivery while keeping courier details', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await stubCourierPayload(
    page,
    () => ({
      courier: {
        name: COURIER_NAME,
        avatarUrl: null,
        vehicle: {
          type: VEHICLE_TYPE.CAR,
          brand: 'Skoda',
          model: 'Octavia',
          licensePlate: '1234 AB-7',
        },
        ratingAverage: null,
        ratingCount: 0,
      },
      deliveryCode: null,
    }),
    ORDER_STATUS.DELIVERED,
  );

  await page.getByRole('button', { name: `Курьер: ${COURIER_NAME}` }).click();
  const dialog = page.getByRole('dialog', { name: `Курьер: ${COURIER_NAME}` });
  await expect(dialog.getByText(ORDER_COURIER_TEXTS.NO_REVIEWS)).toBeVisible();
  await expect(dialog.getByRole('link', { name: ORDER_COURIER_TEXTS.CALL })).toHaveCount(0);
  await expect(dialog.getByText(COURIER_PHONE)).toHaveCount(0);
  await expect(
    dialog.getByRole('button', { name: `Открыть фотографию: ${COURIER_NAME}` }),
  ).toHaveCount(0);
});

test('should fallback to initials when avatar fails to load and close on reassignment', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  let name = COURIER_NAME;
  const brokenUrl = `/api/orders/${LIVE_ORDER_ID}/courier/avatar?v=404`;
  await page.route(`**${brokenUrl}`, (route) => route.fulfill({ status: 404 }));
  const order = await stubCourierPayload(page, () => ({
    courier: {
      name,
      avatarUrl: name === COURIER_NAME ? brokenUrl : null,
      vehicle: { type: VEHICLE_TYPE.FOOT, brand: null, model: null, licensePlate: null },
      ratingAverage: 4.5,
      ratingCount: 2,
      phone: COURIER_PHONE,
    },
    deliveryCode: null,
  }));

  await page.getByRole('button', { name: `Курьер: ${COURIER_NAME}` }).click();
  const dialog = page.getByRole('dialog', { name: `Курьер: ${COURIER_NAME}` });
  await expect(
    dialog.getByRole('button', { name: `Открыть фотографию: ${COURIER_NAME}` }),
  ).toHaveCount(0);

  name = 'Алексей М.';
  order.socket.push(SOCKET_EVENTS.ORDER_COURIER, { orderId: LIVE_ORDER_ID, courierId: 990321 });
  await expect(page.getByRole('button', { name: 'Курьер: Алексей М.' })).toBeVisible();
  await expect(dialog).toHaveCount(0);
});
