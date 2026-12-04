import { expect, test } from '@playwright/test';
import { COURIER_REVIEWS_TEXTS } from '../../src/pages/courier-reviews/config/texts';
import { PROFILE_TEXTS } from '../../src/pages/profile/config/texts';
import { COURIERS_API_PATHS, VEHICLE_TYPE } from '../../src/shared/api/endpoints/courier';
import { REVIEWS_API_PATHS } from '../../src/shared/api/endpoints/review';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { stubOrderLive } from '../support/app-socket';
import { stubCourierOnOrder } from '../support/courier/courier-order';
import { stubSession } from '../support/stub-session';

const INTERNAL_ERROR_STATUS = 500;
const EMPTY_DIST = { '5': 0, '4': 0, '3': 0, '2': 0, '1': 0 };

test('should show empty rating states without fabricated 0.0 across courier surfaces', async ({
  page,
}) => {
  await stubSession(page, ROLE.COURIER);
  await stubOrderLive(page);
  await stubCourierOnOrder(page, {
    order: null,
    profile: {
      isAvailable: false,
      vehicle: null,
      activeOrderId: null,
      ratingAverage: null,
      ratingCount: 0,
    },
  });
  await page.route(`**${API_BASE_PATH}${COURIERS_API_PATHS.STATS_TODAY}*`, (route) =>
    route.fulfill({
      json: {
        delivered: 0,
        distanceKm: 0,
        offersReceived: 0,
        offersAccepted: 0,
        rating: null,
        ratingCount: 0,
      },
    }),
  );
  await page.route(`**${API_BASE_PATH}${REVIEWS_API_PATHS.COURIER_ME_REVIEWS}*`, (route) =>
    route.fulfill({
      json: {
        items: [],
        nextCursor: null,
        summary: { ratingAverage: null, ratingCount: 0 },
        distribution: EMPTY_DIST,
      },
    }),
  );

  await page.goto(APP_ROUTES.COURIER_WORK);
  await expect(page.getByText('Нет отзывов')).toBeVisible();

  await page.goto(APP_ROUTES.COURIER_PROFILE);
  await expect(
    page.getByRole('heading', { name: PROFILE_TEXTS.COURIER_SECTION_TITLE }),
  ).toBeVisible();
  await expect(page.getByText(PROFILE_TEXTS.COURIER_RATING_EMPTY)).toBeVisible();
  await expect(page.getByText('0,0')).toHaveCount(0);

  await page.getByRole('link', { name: PROFILE_TEXTS.COURIER_REVIEWS_ACTION }).click();
  await expect(page).toHaveURL(APP_ROUTES.COURIER_REVIEWS);
  await expect(
    page.getByRole('heading', { name: COURIER_REVIEWS_TEXTS.EMPTY_TITLE }),
  ).toBeVisible();
});

test('should display summary, cursor pagination, error recovery, and mobile layout on courier reviews', async ({
  page,
}) => {
  await stubSession(page, ROLE.COURIER);
  await stubOrderLive(page);
  await stubCourierOnOrder(page, {
    order: null,
    profile: {
      isAvailable: false,
      vehicle: {
        type: VEHICLE_TYPE.CAR,
        brand: 'Skoda',
        model: 'Octavia',
        licensePlate: '1234 AB-7',
      },
      activeOrderId: null,
      ratingAverage: 4.9,
      ratingCount: 3,
    },
  });

  let shouldFailInitial = true;
  const distribution = { '5': 2, '4': 1, '3': 0, '2': 0, '1': 0 };
  await page.route(`**${API_BASE_PATH}${REVIEWS_API_PATHS.COURIER_ME_REVIEWS}*`, (route) => {
    const cursor = new URL(route.request().url()).searchParams.get('cursor');
    if (cursor === null && shouldFailInitial) {
      return route.fulfill({ status: INTERNAL_ERROR_STATUS, json: { message: 'Ошибка сервера' } });
    }
    if (cursor === null) {
      return route.fulfill({
        json: {
          items: [
            {
              reviewId: 30,
              orderId: 48213,
              rating: 5,
              comment: 'Очень быстрая и аккуратная доставка',
              createdAt: '2026-10-12T12:04:00.000Z',
            },
            {
              reviewId: 29,
              orderId: 48112,
              rating: 5,
              comment: null,
              createdAt: '2026-10-09T10:00:00.000Z',
            },
          ],
          nextCursor: 'cursor-page-2',
          summary: { ratingAverage: 4.9, ratingCount: 3 },
          distribution,
        },
      });
    }
    return route.fulfill({
      json: {
        items: [
          {
            reviewId: 28,
            orderId: 48001,
            rating: 4,
            comment: 'Доставили вовремя',
            createdAt: '2026-10-05T09:00:00.000Z',
          },
        ],
        nextCursor: null,
        summary: { ratingAverage: 4.9, ratingCount: 3 },
        distribution,
      },
    });
  });

  await page.setViewportSize({ width: 375, height: 844 });
  await page.goto(APP_ROUTES.COURIER_REVIEWS);
  await expect(page.getByRole('alert')).toContainText('Ошибка сервера');
  shouldFailInitial = false;
  await page.getByRole('button', { name: COURIER_REVIEWS_TEXTS.RETRY }).click();

  await expect(page.getByText('Заказ №48213')).toBeVisible();
  await expect(page.getByText(COURIER_REVIEWS_TEXTS.NO_COMMENT)).toBeVisible();
  await page.getByRole('button', { name: COURIER_REVIEWS_TEXTS.SHOW_MORE }).click();
  await expect(page.getByText('Заказ №48001')).toBeVisible();

  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(hasOverflow).toBe(false);
});
