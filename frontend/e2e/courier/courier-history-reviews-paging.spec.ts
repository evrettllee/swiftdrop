import { expect, test } from '@playwright/test';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { COURIER_REVIEWS_SORT, REVIEWS_API_PATHS } from '../../src/shared/api/endpoints/review';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { stubOrderLive } from '../support/app-socket';
import { historyItem, lastListRequest } from '../support/courier/courier-history';
import { openCourierHistory } from '../support/courier/courier-history-page';
import { stubCourierOnOrder } from '../support/courier/courier-order';
import { stubSession } from '../support/stub-session';

const HISTORY_55 = Array.from({ length: 55 }, (_, index) => historyItem(index));

function makeReviews(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    reviewId: 200 - index,
    orderId: 49000 - index,
    rating: index % 2 === 0 ? 5 : 4,
    comment: `Отзыв ${index + 1}`,
    createdAt: new Date(Date.UTC(2026, 10, 12, 12, 0 - index)).toISOString(),
  }));
}

test('should persist courier history page size across desktop and mobile cursor feed', async ({
  page,
}) => {
  const stub = await openCourierHistory(page, '', HISTORY_55);
  await expect(page.getByText('1–20 из 55')).toBeVisible();

  await page.getByRole('combobox', { name: 'Показывать по' }).selectOption('50');
  await expect(page).toHaveURL(/limit=50/);
  await expect(page.getByText('1–50 из 55')).toBeVisible();
  await expect.poll(() => lastListRequest(stub)?.get('limit')).toBe('50');

  await page.setViewportSize({ width: 375, height: 812 });
  await page.reload();
  await expect(page.getByText('Показано 50 из 55')).toBeVisible();
  await page.getByRole('button', { name: 'Показать ещё' }).click();
  await expect(page.getByText('Показано 55 из 55')).toBeVisible();
});

test('should persist courier reviews batch size and reset cursor when size changes', async ({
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
      ratingAverage: 4.8,
      ratingCount: 25,
    },
  });
  const items = makeReviews(25);
  const requests: URLSearchParams[] = [];

  await page.route(`**${API_BASE_PATH}${REVIEWS_API_PATHS.COURIER_ME_REVIEWS}*`, (route) => {
    const params = new URL(route.request().url()).searchParams;
    requests.push(params);
    const limit = Number(params.get('limit') ?? '20');
    const cursor = params.get('cursor') ?? '';
    const offset = cursor === '' ? 0 : Number(cursor);
    const ordered = params.get('sort') === COURIER_REVIEWS_SORT.OLDEST ? [...items].reverse() : items;
    const end = offset + limit;
    return route.fulfill({
      json: {
        items: ordered.slice(offset, end),
        nextCursor: end < ordered.length ? String(end) : null,
        ...(cursor === '' ? { total: ordered.length } : {}),
        summary: { ratingAverage: 4.8, ratingCount: 25 },
        distribution: { '5': 13, '4': 12, '3': 0, '2': 0, '1': 0 },
      },
    });
  });

  await page.goto(APP_ROUTES.COURIER_REVIEWS);
  await expect(page.getByText('Показано 20 из 25')).toBeVisible();
  await page.getByRole('combobox', { name: 'Показывать по' }).selectOption('50');
  await expect(page.getByText('Показано 25 из 25')).toBeVisible();
  await expect.poll(() => requests.at(-1)?.get('limit')).toBe('50');

  await page.reload();
  await expect(page.getByText('Показано 25 из 25')).toBeVisible();
});
