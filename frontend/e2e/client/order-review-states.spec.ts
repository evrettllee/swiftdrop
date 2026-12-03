import { expect, test } from '@playwright/test';
import { ORDER_REVIEW_TEXTS } from '../../src/pages/order/config/review';
import { ORDER_STATUS, type OrderStatus, ORDERS_API_PATHS } from '../../src/shared/api/endpoints/order';
import { REVIEWS_API_PATHS } from '../../src/shared/api/endpoints/review';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { getOrderPath } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { stubOrderLive } from '../support/app-socket';
import { stubMapbox } from '../support/mapbox';
import { buildTestOrderCourier, buildTestOrderDetails } from '../support/order-details';
import { PARCEL_SEGMENT, stubClientOrderRoute } from '../support/routing';
import { stubSession } from '../support/stub-session';

const DELIVERED_ORDER_ID = 7101;
const NON_DELIVERED_ORDER_ID = 7102;
const CREATED_STATUS = 201;
const INTERNAL_ERROR_STATUS = 500;

test('should hide review form for non-delivered orders and hide fabricated 0.0 courier rating', async ({
  page,
}) => {
  let currentStatus: OrderStatus = ORDER_STATUS.PENDING;
  await stubSession(page, ROLE.CLIENT);
  await stubOrderLive(page);
  await stubMapbox(page);
  await stubClientOrderRoute(page, NON_DELIVERED_ORDER_ID, () => [PARCEL_SEGMENT]);
  await page.route(`**${API_BASE_PATH}${ORDERS_API_PATHS.ORDERS}/${NON_DELIVERED_ORDER_ID}`, (route) =>
    route.fulfill({ json: buildTestOrderDetails(NON_DELIVERED_ORDER_ID, currentStatus) }),
  );
  await page.route(
    `**${API_BASE_PATH}${ORDERS_API_PATHS.courier(NON_DELIVERED_ORDER_ID)}`,
    (route) => route.fulfill({ json: buildTestOrderCourier(currentStatus) }),
  );

  for (const status of [ORDER_STATUS.PENDING, ORDER_STATUS.IN_TRANSIT, ORDER_STATUS.CANCELLED]) {
    currentStatus = status;
    await page.goto(getOrderPath(NON_DELIVERED_ORDER_ID));
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      `№${NON_DELIVERED_ORDER_ID}`,
    );
    await expect(page.getByRole('heading', { name: ORDER_REVIEW_TEXTS.FORM_TITLE })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: ORDER_REVIEW_TEXTS.READONLY_TITLE })).toHaveCount(
      0,
    );
    await expect(page.getByText('0,0')).toHaveCount(0);
  }
});

test('should validate 500-char limit, support keyboard rating without comment, and preserve input on errors', async ({
  page,
}) => {
  await stubSession(page, ROLE.CLIENT);
  await stubOrderLive(page);

  let savedReview: {
    reviewId: number;
    orderId: number;
    rating: number;
    comment: string | null;
    createdAt: string;
  } | null = null;
  let postAttempts = 0;

  await page.route(`**${API_BASE_PATH}${ORDERS_API_PATHS.ORDERS}/${DELIVERED_ORDER_ID}`, (route) =>
    route.fulfill({
      json: {
        ...buildTestOrderDetails(DELIVERED_ORDER_ID, ORDER_STATUS.DELIVERED),
        review: savedReview,
      },
    }),
  );
  await page.route(
    `**${API_BASE_PATH}${ORDERS_API_PATHS.courier(DELIVERED_ORDER_ID)}`,
    (route) => {
      const base = buildTestOrderCourier(ORDER_STATUS.DELIVERED);
      return route.fulfill({
        json: {
          ...base,
          courier:
            base.courier === null
              ? null
              : {
                  ...base.courier,
                  ratingAverage: savedReview === null ? null : savedReview.rating,
                  ratingCount: savedReview === null ? 0 : 1,
                },
        },
      });
    },
  );
  await page.route(
    `**${API_BASE_PATH}${REVIEWS_API_PATHS.orderReview(DELIVERED_ORDER_ID)}`,
    async (route) => {
      postAttempts += 1;
      if (postAttempts === 1) {
        await route.fulfill({
          status: INTERNAL_ERROR_STATUS,
          json: { message: 'Сервис временно недоступен' },
        });
        return;
      }
      const body = route.request().postDataJSON() as { rating: number; comment: string | null };
      savedReview = {
        reviewId: 501,
        orderId: DELIVERED_ORDER_ID,
        rating: body.rating,
        comment: body.comment,
        createdAt: '2026-10-12T12:04:00.000Z',
      };
      await route.fulfill({ status: CREATED_STATUS, json: savedReview });
    },
  );

  await page.goto(getOrderPath(DELIVERED_ORDER_ID));
  await expect(page.getByText('0,0')).toHaveCount(0);

  const submitButton = page.getByRole('button', { name: ORDER_REVIEW_TEXTS.SUBMIT });
  await submitButton.click();
  await expect(page.getByText(ORDER_REVIEW_TEXTS.RATING_REQUIRED)).toBeVisible();
  expect(postAttempts).toBe(0);

  const firstStar = page.getByRole('radio', { name: ORDER_REVIEW_TEXTS.ratingOption(1) });
  await firstStar.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(
    page.getByRole('radio', { name: ORDER_REVIEW_TEXTS.ratingOption(3) }),
  ).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByText(ORDER_REVIEW_TEXTS.ratingSelected(3))).toBeVisible();

  const commentInput = page.getByLabel(ORDER_REVIEW_TEXTS.COMMENT_LABEL);
  await commentInput.fill('а'.repeat(501));
  await expect(page.getByText('501 / 500')).toBeVisible();
  await submitButton.click();
  await expect(page.getByText(ORDER_REVIEW_TEXTS.COMMENT_TOO_LONG)).toBeVisible();
  await expect(commentInput).toHaveAttribute('aria-invalid', 'true');
  expect(postAttempts).toBe(0);

  const draftText = '   ';
  await commentInput.fill(draftText);
  await submitButton.click();
  await expect(page.getByRole('alert')).toContainText('Сервис временно недоступен');
  await expect(commentInput).toHaveValue(draftText);

  await submitButton.click();
  await expect(page.getByRole('heading', { name: ORDER_REVIEW_TEXTS.READONLY_TITLE })).toBeVisible();
  await expect(page.getByText(ORDER_REVIEW_TEXTS.ratingValue(3))).toBeVisible();
  await expect(page.getByText(ORDER_REVIEW_TEXTS.NO_COMMENT)).toBeVisible();
  await expect(page.getByText('3,0')).toBeVisible();
  await expect(page.getByText('(1 отзыв)')).toBeVisible();
});
