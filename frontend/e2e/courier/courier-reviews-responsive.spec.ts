import { expect, type Locator, type Page, test } from '@playwright/test';
import { COURIER_REVIEWS_TEXTS } from '../../src/pages/courier-reviews/config/texts';
import { REVIEWS_API_PATHS } from '../../src/shared/api/endpoints/review';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { stubOrderLive } from '../support/app-socket';
import { stubCourierOnOrder } from '../support/courier/courier-order';
import { stubSession } from '../support/stub-session';

const LARGE_DISTRIBUTION = { '5': 10234, '4': 1890, '3': 240, '2': 86, '1': 0 };
const LONG_COMMENT =
  'Быстрая доставка: https://swiftdrop.example.com/very-long-tracking-segment-without-spaces-1234567890';
const MIN_TOUCH_PX = 44;

async function expectMinTargetsAndNoOverlap(locator: Locator) {
  const rects = await locator.evaluateAll((elements) =>
    elements.map((element) => {
      const r = element.getBoundingClientRect();
      return {
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        w: r.width,
        h: r.height,
      };
    }),
  );
  for (const rect of rects) {
    expect(rect.w).toBeGreaterThanOrEqual(MIN_TOUCH_PX);
    expect(rect.h).toBeGreaterThanOrEqual(MIN_TOUCH_PX);
  }
  for (let i = 0; i < rects.length; i += 1) {
    for (let j = i + 1; j < rects.length; j += 1) {
      const a = rects[i];
      const b = rects[j];
      const gapX = a.right <= b.left || b.right <= a.left;
      const gapY = a.bottom <= b.top || b.bottom <= a.top;
      expect(gapX || gapY).toBe(true);
    }
  }
}

async function setupLargeCourierReviews(page: Page) {
  await stubSession(page, ROLE.COURIER);
  await stubOrderLive(page);
  await stubCourierOnOrder(page, {
    order: null,
    profile: {
      isAvailable: false,
      vehicle: null,
      activeOrderId: null,
      ratingAverage: 4.8,
      ratingCount: 12450,
    },
  });
  await page.route(`**${API_BASE_PATH}${REVIEWS_API_PATHS.COURIER_ME_REVIEWS}*`, (route) => {
    const rating = new URL(route.request().url()).searchParams.get('rating');
    const items =
      rating === '1'
        ? []
        : [
            {
              reviewId: 90,
              orderId: 48999,
              rating: 5,
              comment: LONG_COMMENT,
              createdAt: '2026-10-12T12:04:00.000Z',
            },
          ];
    return route.fulfill({
      json: {
        items,
        nextCursor: rating === '1' ? null : 'next-page',
        total: rating === '1' ? 0 : 12450,
        summary: { ratingAverage: 4.8, ratingCount: 12450 },
        distribution: LARGE_DISTRIBUTION,
      },
    });
  });
}

test('should keep courier reviews touch targets at 44px, unclipped counts, and zero overflow at 320px', async ({
  page,
}) => {
  await setupLargeCourierReviews(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(APP_ROUTES.COURIER_REVIEWS);

  const distButtons = page.getByLabel(COURIER_REVIEWS_TEXTS.DISTRIBUTION_LABEL).getByRole('button');
  const filterChips = page
    .getByRole('group', { name: COURIER_REVIEWS_TEXTS.FILTER_GROUP_LABEL })
    .getByRole('button');

  await expect(distButtons).toHaveCount(5);
  await expectMinTargetsAndNoOverlap(distButtons);
  await expectMinTargetsAndNoOverlap(filterChips);

  await page.setViewportSize({ width: 320, height: 640 });
  await expectMinTargetsAndNoOverlap(distButtons);
  await expectMinTargetsAndNoOverlap(filterChips);

  const pageSizeBox = await page.getByRole('combobox', { name: 'Показывать по' }).boundingBox();
  const showMoreBox = await page
    .getByRole('button', { name: COURIER_REVIEWS_TEXTS.SHOW_MORE })
    .boundingBox();
  expect(pageSizeBox?.height).toBeGreaterThanOrEqual(MIN_TOUCH_PX);
  expect(showMoreBox?.height).toBeGreaterThanOrEqual(MIN_TOUCH_PX);

  const layoutAudit = await page.evaluate(() => {
    const counts = Array.from(
      document.querySelectorAll('[aria-label="Распределение оценок"] button > span:last-child'),
    );
    const widths = counts.map((el) => Math.round(el.getBoundingClientRect().width));
    const clipped = counts.some(
      (el) => el.scrollWidth > Math.ceil(el.getBoundingClientRect().width),
    );
    return {
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      clipped,
      uniformWidths: new Set(widths).size === 1,
    };
  });
  expect(layoutAudit.overflow).toBeLessThanOrEqual(0);
  expect(layoutAudit.clipped).toBe(false);
  expect(layoutAudit.uniformWidths).toBe(true);
});

test('should toggle and reset courier reviews filters via keyboard and hide pagination on filtered empty state', async ({
  page,
}) => {
  await setupLargeCourierReviews(page);
  await page.setViewportSize({ width: 375, height: 844 });
  await page.goto(APP_ROUTES.COURIER_REVIEWS);

  const distButtons = page.getByLabel(COURIER_REVIEWS_TEXTS.DISTRIBUTION_LABEL).getByRole('button');
  const filterGroup = page.getByRole('group', { name: COURIER_REVIEWS_TEXTS.FILTER_GROUP_LABEL });
  const bar5 = distButtons.first();

  await bar5.focus();
  await page.keyboard.press('Enter');
  await expect(bar5).toHaveAttribute('aria-pressed', 'true');
  await expect(filterGroup.getByRole('button', { name: '5' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await page.keyboard.press('Space');
  await expect(bar5).toHaveAttribute('aria-pressed', 'false');
  await expect(
    filterGroup.getByRole('button', { name: COURIER_REVIEWS_TEXTS.FILTER_ALL }),
  ).toHaveAttribute('aria-pressed', 'true');

  await filterGroup.getByRole('button', { name: '1' }).click();
  await expect(
    page.getByRole('heading', { name: COURIER_REVIEWS_TEXTS.FILTERED_EMPTY_TITLE }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /Сбросить/ })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Показывать по' })).toHaveCount(0);
});
