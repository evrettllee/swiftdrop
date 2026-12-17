import { expect, test } from '@playwright/test';
import { COURIER_LAYOUT_TEXTS } from '../../src/app/layouts/courier-layout/navigation';
import { COURIER_REVIEWS_TEXTS } from '../../src/pages/courier-reviews/config/texts';
import { FORBIDDEN_TEXTS } from '../../src/pages/forbidden/config/texts';
import { COURIER_REVIEWS_SORT, REVIEWS_API_PATHS } from '../../src/shared/api/endpoints/review';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { stubOrderLive } from '../support/app-socket';
import { stubCourierOnOrder } from '../support/courier/courier-order';
import { stubSession } from '../support/stub-session';

test('should navigate via courier sidebar link, filter by rating, show distribution, and sort reviews', async ({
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
      ratingAverage: 4.9,
      ratingCount: 3,
    },
  });

  const distribution = { '5': 2, '4': 1, '3': 0, '2': 0, '1': 0 };
  const allItems = [
    {
      reviewId: 30,
      orderId: 48213,
      rating: 5,
      comment: 'Отлично',
      createdAt: '2026-10-12T12:04:00.000Z',
    },
    {
      reviewId: 29,
      orderId: 48112,
      rating: 5,
      comment: null,
      createdAt: '2026-10-09T10:00:00.000Z',
    },
    {
      reviewId: 28,
      orderId: 48001,
      rating: 4,
      comment: 'Хорошо',
      createdAt: '2026-10-05T09:00:00.000Z',
    },
  ];

  await page.route(`**${API_BASE_PATH}${REVIEWS_API_PATHS.COURIER_ME_REVIEWS}*`, (route) => {
    const url = new URL(route.request().url());
    const rating = url.searchParams.get('rating');
    const sort = url.searchParams.get('sort') ?? COURIER_REVIEWS_SORT.NEWEST;
    const filtered =
      rating === null ? allItems : allItems.filter((item) => String(item.rating) === rating);
    const sorted = sort === COURIER_REVIEWS_SORT.RATING_LOW ? [...filtered].reverse() : filtered;

    return route.fulfill({
      json: {
        items: sorted,
        nextCursor: null,
        summary: { ratingAverage: 4.9, ratingCount: 3 },
        distribution,
      },
    });
  });

  await page.goto(APP_ROUTES.COURIER_WORK);
  const nav = page.getByRole('navigation', { name: COURIER_LAYOUT_TEXTS.NAV_LABEL });
  await nav.getByRole('link', { name: COURIER_LAYOUT_TEXTS.NAV_REVIEWS }).click();
  await expect(page).toHaveURL(APP_ROUTES.COURIER_REVIEWS);

  await expect(page.getByLabel(COURIER_REVIEWS_TEXTS.DISTRIBUTION_LABEL)).toBeVisible();
  await page
    .getByRole('group', { name: COURIER_REVIEWS_TEXTS.FILTER_GROUP_LABEL })
    .getByRole('button', { name: '4' })
    .click();
  await expect(page.getByText('Заказ №48001')).toBeVisible();
  await expect(page.getByText('Заказ №48213')).toHaveCount(0);

  await page
    .getByRole('group', { name: COURIER_REVIEWS_TEXTS.FILTER_GROUP_LABEL })
    .getByRole('button', { name: '1' })
    .click();
  await expect(
    page.getByRole('heading', { name: COURIER_REVIEWS_TEXTS.FILTERED_EMPTY_TITLE }),
  ).toBeVisible();
  await page
    .getByRole('group', { name: COURIER_REVIEWS_TEXTS.FILTER_GROUP_LABEL })
    .getByRole('button', { name: COURIER_REVIEWS_TEXTS.FILTER_ALL })
    .click();

  const sortSelect = page.getByLabel(COURIER_REVIEWS_TEXTS.SORT_LABEL);
  await sortSelect.selectOption(COURIER_REVIEWS_SORT.RATING_LOW);
  await expect(sortSelect).toHaveValue(COURIER_REVIEWS_SORT.RATING_LOW);
  await expect(
    page.getByRole('list', { name: COURIER_REVIEWS_TEXTS.PAGE_TITLE }).locator('li').first(),
  ).toContainText('Заказ №48001');
});

test('should block non-courier roles from accessing courier reviews route', async ({ page }) => {
  await stubSession(page, ROLE.CLIENT);
  await page.goto(APP_ROUTES.COURIER_REVIEWS);
  await expect(page.getByRole('heading', { name: FORBIDDEN_TEXTS.FORBIDDEN_TITLE })).toBeVisible();
});
