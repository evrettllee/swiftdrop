import { expect, test } from '@playwright/test';
import { ORDER_REVIEW_TEXTS } from '../../src/features/order-review/config/texts';
import { ORDER_STATUS, ORDERS_API_PATHS } from '../../src/shared/api/endpoints/order';
import { REVIEWS_API_PATHS } from '../../src/shared/api/endpoints/review';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { APP_ROUTES, getOrderPath } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { stubOrderLive } from '../support/app-socket';
import { stubMapbox } from '../support/mapbox';
import { buildTestOrderCourier, buildTestOrderDetails } from '../support/order-details';
import { stubSession } from '../support/stub-session';

const FIRST_ORDER_ID = 7103;
const SECOND_ORDER_ID = 7104;
const CONFLICT_STATUS = 409;
const PHONE_VIEWPORT = { width: 375, height: 844 };

function buildOrdersListItem(orderId: number) {
  const details = buildTestOrderDetails(orderId, ORDER_STATUS.DELIVERED);
  return {
    orderId,
    status: ORDER_STATUS.DELIVERED,
    price: details.price,
    currency: details.currency,
    createdAt: details.createdAt.toISOString(),
    estimatedDeliveryAt: details.estimatedDeliveryAt?.toISOString() ?? null,
    pickup: details.pickup,
    delivery: details.delivery,
    courier: { name: 'Дмитрий С.' },
  };
}

test('should isolate drafts across SPA order navigation, guard double submits, and reconcile 409 conflict', async ({
  page,
}) => {
  await page.setViewportSize(PHONE_VIEWPORT);
  await stubSession(page, ROLE.CLIENT);
  await stubOrderLive(page);
  await stubMapbox(page);

  let authoritativeReview: {
    reviewId: number;
    rating: number;
    comment: string | null;
    createdAt: string;
  } | null = null;
  let postCount = 0;

  await page.route(`**${API_BASE_PATH}${ORDERS_API_PATHS.ORDERS}?*`, (route) =>
    route.fulfill({
      json: { items: [buildOrdersListItem(SECOND_ORDER_ID)], nextCursor: null, total: 1 },
    }),
  );
  await page.route(`**${API_BASE_PATH}${ORDERS_API_PATHS.ORDERS}/${FIRST_ORDER_ID}`, (route) =>
    route.fulfill({ json: buildTestOrderDetails(FIRST_ORDER_ID, ORDER_STATUS.DELIVERED) }),
  );
  await page.route(`**${API_BASE_PATH}${ORDERS_API_PATHS.courier(FIRST_ORDER_ID)}`, (route) =>
    route.fulfill({ json: buildTestOrderCourier(ORDER_STATUS.DELIVERED) }),
  );
  await page.route(`**${API_BASE_PATH}${ORDERS_API_PATHS.ORDERS}/${SECOND_ORDER_ID}`, (route) =>
    route.fulfill({
      json: {
        ...buildTestOrderDetails(SECOND_ORDER_ID, ORDER_STATUS.DELIVERED),
        review: authoritativeReview,
      },
    }),
  );
  await page.route(`**${API_BASE_PATH}${ORDERS_API_PATHS.courier(SECOND_ORDER_ID)}`, (route) =>
    route.fulfill({ json: buildTestOrderCourier(ORDER_STATUS.DELIVERED) }),
  );
  await page.route(
    `**${API_BASE_PATH}${REVIEWS_API_PATHS.orderReview(SECOND_ORDER_ID)}`,
    async (route) => {
      postCount += 1;
      authoritativeReview = {
        reviewId: 808,
        rating: 5,
        comment: 'а'.repeat(200),
        createdAt: '2026-10-12T12:10:00.000Z',
      };
      await new Promise((resolve) => setTimeout(resolve, 150));
      await route.fulfill({
        status: CONFLICT_STATUS,
        json: { message: 'Отзыв для этого заказа уже оставлен' },
      });
    },
  );

  await page.goto(getOrderPath(FIRST_ORDER_ID));
  await page.getByRole('radio', { name: ORDER_REVIEW_TEXTS.ratingOption(4) }).click();
  await page.getByLabel(ORDER_REVIEW_TEXTS.COMMENT_LABEL).fill('Черновик первого заказа');

  await page.getByRole('link', { name: 'Все заказы' }).click();
  await expect(page).toHaveURL(APP_ROUTES.ORDERS);
  await page.getByRole('link', { name: new RegExp(`№${SECOND_ORDER_ID}`) }).click();
  await expect(page).toHaveURL(getOrderPath(SECOND_ORDER_ID));

  await expect(
    page.getByRole('radio', { name: ORDER_REVIEW_TEXTS.ratingOption(4) }),
  ).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByLabel(ORDER_REVIEW_TEXTS.COMMENT_LABEL)).toHaveValue('');

  await page.getByRole('radio', { name: ORDER_REVIEW_TEXTS.ratingOption(5) }).click();
  const submitButton = page.getByRole('button', { name: ORDER_REVIEW_TEXTS.SUBMIT });
  await submitButton.click();
  await submitButton.click({ force: true });

  await expect(
    page.getByRole('heading', { name: ORDER_REVIEW_TEXTS.READONLY_TITLE }),
  ).toBeVisible();
  await expect(page.getByText('а'.repeat(200))).toBeVisible();
  await expect(page.getByRole('button', { name: ORDER_REVIEW_TEXTS.SUBMIT })).toHaveCount(0);
  expect(postCount).toBe(1);

  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(hasOverflow).toBe(false);
});
