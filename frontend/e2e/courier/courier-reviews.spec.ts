import { expect, test } from '@playwright/test';
import { VEHICLE_TYPE } from '../../src/shared/api/endpoints/courier';
import { REVIEWS_API_PATHS } from '../../src/shared/api/endpoints/review';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { COURIER_REVIEWS_TEXTS } from '../../src/pages/courier-reviews/config/texts';
import { FORBIDDEN_TEXTS } from '../../src/pages/forbidden/config/texts';
import { PROFILE_TEXTS } from '../../src/pages/profile/config/texts';
import { stubOrderLive } from '../support/app-socket';
import { stubCourierOnOrder } from '../support/courier/courier-order';
import { stubSession } from '../support/stub-session';

const INTERNAL_ERROR_STATUS = 500;

test('should show empty rating states without fabricated 0.0 on courier profile and reviews page', async ({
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
  await page.route(`**${API_BASE_PATH}${REVIEWS_API_PATHS.COURIER_ME_REVIEWS}*`, (route) =>
    route.fulfill({
      json: {
        items: [],
        nextCursor: null,
        summary: { ratingAverage: null, ratingCount: 0 },
      },
    }),
  );

  await page.goto(APP_ROUTES.COURIER_PROFILE);
  await expect(page.getByRole('heading', { name: PROFILE_TEXTS.COURIER_SECTION_TITLE })).toBeVisible();
  await expect(page.getByText(PROFILE_TEXTS.COURIER_RATING_EMPTY)).toBeVisible();
  await expect(page.getByText('0,0')).toHaveCount(0);

  await page.getByRole('link', { name: PROFILE_TEXTS.COURIER_REVIEWS_ACTION }).click();
  await expect(page).toHaveURL(APP_ROUTES.COURIER_REVIEWS);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(COURIER_REVIEWS_TEXTS.PAGE_TITLE);
  await expect(page.getByRole('heading', { name: COURIER_REVIEWS_TEXTS.EMPTY_TITLE })).toBeVisible();
  await expect(page.getByText('0,0')).toHaveCount(0);
});

test('should display aggregated summary, cursor pagination, error recovery, and mobile layout on courier reviews', async ({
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
  await page.route(`**${API_BASE_PATH}${REVIEWS_API_PATHS.COURIER_ME_REVIEWS}*`, (route) => {
    const url = new URL(route.request().url());
    const cursor = url.searchParams.get('cursor');

    if (cursor === null) {
      if (shouldFailInitial) {
        return route.fulfill({
          status: INTERNAL_ERROR_STATUS,
          json: { message: 'Ошибка сервера' },
        });
      }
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
      },
    });
  });

  await page.setViewportSize({ width: 375, height: 844 });
  await page.goto(APP_ROUTES.COURIER_PROFILE);
  await expect(page.getByText('4,9')).toBeVisible();
  await expect(page.getByText('(3 отзыва)')).toBeVisible();

  await page.getByRole('link', { name: PROFILE_TEXTS.COURIER_REVIEWS_ACTION }).click();
  await expect(page.getByRole('alert')).toContainText('Ошибка сервера');
  shouldFailInitial = false;
  await page.getByRole('button', { name: COURIER_REVIEWS_TEXTS.RETRY }).click();

  await expect(page.getByText('4,9')).toBeVisible();
  await expect(page.getByText(COURIER_REVIEWS_TEXTS.basedOn('3 отзывов'))).toBeVisible();
  await expect(page.getByText(COURIER_REVIEWS_TEXTS.PRIVACY_NOTE)).toBeVisible();
  await expect(page.getByText('Заказ №48213')).toBeVisible();
  await expect(page.getByText('Очень быстрая и аккуратная доставка')).toBeVisible();
  await expect(page.getByText('Заказ №48112')).toBeVisible();
  await expect(page.getByText(COURIER_REVIEWS_TEXTS.NO_COMMENT)).toBeVisible();

  await page.getByRole('button', { name: COURIER_REVIEWS_TEXTS.SHOW_MORE }).click();
  await expect(page.getByText('Заказ №48001')).toBeVisible();
  await expect(page.getByText('Доставили вовремя')).toBeVisible();
  await expect(page.getByRole('button', { name: COURIER_REVIEWS_TEXTS.SHOW_MORE })).toHaveCount(0);

  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(hasOverflow).toBe(false);
});

test('should block non-courier roles from accessing courier reviews route', async ({ page }) => {
  await stubSession(page, ROLE.CLIENT);
  await page.goto(APP_ROUTES.COURIER_REVIEWS);
  await expect(page.getByRole('heading', { name: FORBIDDEN_TEXTS.FORBIDDEN_TITLE })).toBeVisible();
});
