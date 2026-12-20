import { expect, type Page, test } from '@playwright/test';
import { MANAGER_ORDER_TEXTS } from '../../src/pages/manager/order/config/texts';
import {
  assignedOrder,
  MANAGER_ORDER_ID,
  pushOrderEvent,
  stubManagerOrder,
} from '../support/manager/manager-order';

const CLIENT_AVATAR_URL = `/api/manager/orders/${MANAGER_ORDER_ID}/client/avatar?v=100`;
const COURIER_AVATAR_URL = '/api/manager/couriers/3/avatar?v=200';
const CLIENT_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" fill="#0f766e"/><circle cx="120" cy="96" r="44" fill="#ccfbf1"/></svg>';
const COURIER_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" fill="#1d4ed8"/><circle cx="120" cy="96" r="44" fill="#dbeafe"/></svg>';

async function openManagerOrder(
  page: Page,
  opts: {
    clientAvatar?: string | null;
    courierAvatar?: string | null;
    rating?: number | null;
    ratingCount?: number;
    phone?: string | null;
  } = {},
) {
  const base = assignedOrder();
  const order = {
    ...base,
    client: {
      ...base.client,
      phone: opts.phone === undefined ? base.client.phone : opts.phone,
      avatarUrl: opts.clientAvatar === undefined ? CLIENT_AVATAR_URL : opts.clientAvatar,
    },
    courier:
      base.courier === null
        ? null
        : {
            ...base.courier,
            avatarUrl: opts.courierAvatar === undefined ? COURIER_AVATAR_URL : opts.courierAvatar,
            ratingAverage: opts.rating === undefined ? 4.8 : opts.rating,
            ratingCount: opts.ratingCount === undefined ? 9 : opts.ratingCount,
          },
  };
  let profileRequests = 0;
  await page.route('**/api/profile**', (r) => {
    profileRequests += 1;
    return r.abort();
  });
  await page.route(`**${CLIENT_AVATAR_URL}`, (r) =>
    r.fulfill({ contentType: 'image/svg+xml', body: CLIENT_SVG }),
  );
  await page.route(`**${COURIER_AVATAR_URL}`, (r) =>
    r.fulfill({ contentType: 'image/svg+xml', body: COURIER_SVG }),
  );
  const stub = await stubManagerOrder(page, order);
  await page.goto(`/manager/orders/${MANAGER_ORDER_ID}`);
  return { stub, getProfileRequests: () => profileRequests };
}

test('should open client and courier quick views on desktop with photo viewer and preserved actions', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { getProfileRequests } = await openManagerOrder(page);

  await page.getByRole('button', { name: 'Клиент: Виктор Шуляк' }).click();
  const clientDialog = page.getByRole('dialog', { name: 'Клиент: Виктор Шуляк' });
  await expect(clientDialog).toBeVisible();
  await expect(clientDialog.getByText('v.shulyak@mail.by')).toBeVisible();
  await expect(
    clientDialog.getByRole('link', { name: MANAGER_ORDER_TEXTS.CALL_CLIENT }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Курьер: Андрей Король' }).click();
  await expect(clientDialog).toHaveCount(0);
  const courierDialog = page.getByRole('dialog', { name: 'Курьер: Андрей Король' });
  await expect(courierDialog).toBeVisible();
  await expect(courierDialog.getByText('4,8')).toBeVisible();
  await expect(courierDialog.getByText('4521 KE-7')).toBeVisible();
  await expect(courierDialog.getByRole('button', { name: /Переназначить/ })).toHaveCount(0);

  await courierDialog.getByRole('button', { name: 'Открыть фотографию: Андрей Король' }).click();
  const viewer = page.getByRole('dialog', { name: 'Андрей Король', exact: true });
  await expect(viewer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);
  await expect(courierDialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(courierDialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Переназначить курьера' })).toBeVisible();
  expect(getProfileRequests()).toBe(0);
});

test('should hide missing client phone, show no-reviews courier and close on reassignment', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { stub } = await openManagerOrder(page, {
    phone: null,
    courierAvatar: null,
    rating: null,
    ratingCount: 0,
  });

  await page.getByRole('button', { name: 'Клиент: Виктор Шуляк' }).click();
  const clientDialog = page.getByRole('dialog', { name: 'Клиент: Виктор Шуляк' });
  await expect(
    clientDialog.getByRole('link', { name: MANAGER_ORDER_TEXTS.CALL_CLIENT }),
  ).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Курьер: Андрей Король' }).click();
  const courierDialog = page.getByRole('dialog', { name: 'Курьер: Андрей Король' });
  await expect(courierDialog.getByText(MANAGER_ORDER_TEXTS.NO_REVIEWS)).toBeVisible();
  await expect(courierDialog.getByRole('button', { name: /Открыть фотографию/ })).toHaveCount(0);

  stub.order = {
    ...stub.order,
    courier: stub.order.courier ? { ...stub.order.courier, id: 99, name: 'Павел Новый' } : null,
  };
  pushOrderEvent(stub, MANAGER_ORDER_ID);
  await expect(page.getByRole('button', { name: 'Курьер: Павел Новый' })).toBeVisible();
  await expect(courierDialog).toHaveCount(0);
});

test('should open mobile bottom sheet quick view in manager order details', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openManagerOrder(page);
  await page.getByRole('button', { name: 'Клиент: Виктор Шуляк' }).click();

  const sheet = page.getByRole('dialog', { name: MANAGER_ORDER_TEXTS.ROLE_CLIENT });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText('v.shulyak@mail.by')).toBeVisible();
});
