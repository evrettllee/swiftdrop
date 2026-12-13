import { expect, test } from '@playwright/test';
import { ORDER_REVIEW_TEXTS } from '../../src/features/order-review/config/texts';
import { ORDERS_TEXTS } from '../../src/pages/orders/config/texts';
import { ORDER_STATUS, ORDERS_API_PATHS } from '../../src/shared/api/endpoints/order';
import { REVIEWS_API_PATHS } from '../../src/shared/api/endpoints/review';
import { API_BASE_PATH, HTTP_STATUS } from '../../src/shared/api/request-config';
import { APP_ROUTES, getOrderPath } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { stubOrderLive } from '../support/app-socket';
import { myOrders } from '../support/client/my-orders-fixtures';
import { stubMyOrders } from '../support/client/my-orders';
import { stubMapbox } from '../support/mapbox';
import { buildTestOrderCourier, buildTestOrderDetails } from '../support/order-details';
import { PARCEL_SEGMENT, stubClientOrderRoute } from '../support/routing';
import { stubSession } from '../support/stub-session';

const CREATED_STATUS = 201;
const EXPIRED_HOURS = 25;
const HOUR_MS = 60 * 60 * 1000;

test('should filter unrated orders, submit review from order card dialog, and dismiss prompt persistently', async ({
  page,
}) => {
  const orders = myOrders();
  await stubMyOrders(page, orders);

  await page.route(`**${API_BASE_PATH}${REVIEWS_API_PATHS.orderReview(48201)}`, async (route) => {
    const target = orders.find((item) => item.orderId === 48201);
    if (target !== undefined) {
      target.hasReview = true;
    }
    await route.fulfill({
      status: CREATED_STATUS,
      json: {
        reviewId: 501,
        orderId: 48201,
        rating: 5,
        comment: 'Отличный курьер',
        createdAt: new Date().toISOString(),
      },
    });
  });

  const prompt = page.getByRole('complementary', {
    name: ORDER_REVIEW_TEXTS.promptTitle('№48201'),
  });
  await page.goto(APP_ROUTES.PROFILE);
  await expect(prompt).toHaveCount(0);
  await page.goto(APP_ROUTES.ORDERS);
  await expect(prompt).toBeVisible();
  expect(
    await prompt.evaluate((el) => {
      const btns = Array.from(el.querySelectorAll('div > button'));
      const d = btns.find((b) => b.textContent?.includes('Позже'))?.getBoundingClientRect();
      const r = btns
        .find((b) => b.textContent?.includes('Оценить доставку'))
        ?.getBoundingClientRect();
      return Boolean(d && r && Math.abs(d.top - r.top) <= 2 && d.right <= r.left);
    }),
  ).toBe(true);
  await prompt.getByRole('button', { name: ORDER_REVIEW_TEXTS.PROMPT_DISMISS }).click();
  await expect(prompt).toHaveCount(0);
  await page.reload();
  await expect(prompt).toHaveCount(0);

  await expect(page.getByText(ORDERS_TEXTS.unratedReminder(6))).toBeVisible();
  await page.getByRole('button', { name: ORDERS_TEXTS.UNRATED_FILTER }).click();
  await expect(page).toHaveURL(`${APP_ROUTES.ORDERS}?unrated=true`);

  const firstCard = page.getByRole('tabpanel').locator('article').first();
  await expect(firstCard).toContainText('№48201');
  await firstCard.getByRole('button', { name: ORDER_REVIEW_TEXTS.RATE_ACTION }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect
    .poll(async () => {
      const boxes = await dialog
        .getByRole('radio')
        .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
      return boxes.every((box) => box.width >= 44 && box.height >= 44);
    })
    .toBe(true);
  await dialog.getByRole('radio', { name: ORDER_REVIEW_TEXTS.ratingOption(5) }).click();
  await dialog.getByLabel(ORDER_REVIEW_TEXTS.COMMENT_LABEL).fill('Отличный курьер');
  await dialog.getByRole('button', { name: ORDER_REVIEW_TEXTS.SUBMIT }).click();

  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('№48201')).toHaveCount(0);
});

test('should hide edit and delete after 24h and handle backend 409 window expiration gracefully', async ({
  page,
}) => {
  await stubSession(page, ROLE.CLIENT);
  await stubOrderLive(page);
  await stubMapbox(page);
  await stubClientOrderRoute(page, 7201, () => [PARCEL_SEGMENT]);

  let isExpiredOnServer = false;
  const freshCreatedAt = new Date(Date.now() - HOUR_MS).toISOString();
  const expiredCreatedAt = new Date(Date.now() - EXPIRED_HOURS * HOUR_MS).toISOString();

  await page.route(`**${API_BASE_PATH}${ORDERS_API_PATHS.ORDERS}/7201`, (route) =>
    route.fulfill({
      json: {
        ...buildTestOrderDetails(7201, ORDER_STATUS.DELIVERED),
        review: {
          reviewId: 88,
          rating: 5,
          comment: 'Всё хорошо',
          createdAt: isExpiredOnServer ? expiredCreatedAt : freshCreatedAt,
        },
      },
    }),
  );
  await page.route(`**${API_BASE_PATH}${ORDERS_API_PATHS.courier(7201)}`, (route) =>
    route.fulfill({ json: buildTestOrderCourier(ORDER_STATUS.DELIVERED) }),
  );
  await page.route(`**${API_BASE_PATH}${REVIEWS_API_PATHS.orderReview(7201)}`, (route) => {
    isExpiredOnServer = true;
    return route.fulfill({
      status: HTTP_STATUS.CONFLICT,
      json: {
        message: 'Редактировать или удалить отзыв можно только в течение 24 часов после создания',
      },
    });
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(getOrderPath(7201));
  await page.getByRole('button', { name: ORDER_REVIEW_TEXTS.EDIT_ACTION }).click();
  const saveReviewButton = page.getByRole('button', { name: ORDER_REVIEW_TEXTS.SAVE_CHANGES });
  const checkReviewButtons = () =>
    saveReviewButton.evaluate((saveEl) => {
      const formEl = saveEl.closest('form');
      const cancelEl = Array.from(formEl?.querySelectorAll('button') ?? []).find((b) =>
        b.textContent?.includes('Отмена'),
      );
      const s = saveEl.getBoundingClientRect();
      const c = cancelEl?.getBoundingClientRect();
      const f = formEl?.getBoundingClientRect();
      return Boolean(
        f && c && Math.abs(f.right - s.right) <= 2 && c.right <= s.left && s.bottom <= f.bottom + 2,
      );
    });
  expect(await checkReviewButtons()).toBe(true);
  await page.setViewportSize({ width: 375, height: 844 });
  expect(
    await saveReviewButton.evaluate((el) => {
      const f = el.closest('form')?.getBoundingClientRect();
      return Boolean(f && Math.abs(f.width - el.getBoundingClientRect().width) <= 2);
    }),
  ).toBe(true);
  await page.setViewportSize({ width: 1440, height: 900 });
  await saveReviewButton.click();

  await expect(page.getByRole('button', { name: ORDER_REVIEW_TEXTS.EDIT_ACTION })).toHaveCount(0);
  await expect(page.getByRole('button', { name: ORDER_REVIEW_TEXTS.DELETE_ACTION })).toHaveCount(0);
});
