import { expect, type Page, test } from '@playwright/test';
import { ORDER_DRAFT_STORAGE_KEY } from '../../src/features/order-draft/config/order-draft';
import { LANDING_TEXTS } from '../../src/pages/landing/config/texts';
import { PRIVACY_DOCUMENT } from '../../src/pages/legal/config/privacy';
import { LEGAL_TEXTS } from '../../src/pages/legal/config/texts';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { AUTH_API_PATHS } from '../../src/shared/api/endpoints/auth';
import { UI_TEXTS } from '../../src/shared/config/texts';
import { APP_ROUTES, LANDING_SECTION_ID } from '../../src/shared/routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { stubAppSocket } from '../support/app-socket';
import { stubMapbox } from '../support/mapbox';
import { stubSession } from '../support/stub-session';

const MOBILE_VIEWPORT = { width: 375, height: 812 };
const DESKTOP_VIEWPORT = { width: 1440, height: 900 };

async function stubGuest(page: Page): Promise<void> {
  await stubMapbox(page);
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.ME}`, (route) =>
    route.fulfill({ status: 401, json: { message: 'Требуется авторизация' } }),
  );
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.REFRESH}`, (route) =>
    route.fulfill({ status: 401, json: { message: 'Требуется авторизация' } }),
  );
}

test('should collapse mobile contents on selection and navigate footer, anchors and back button', async ({
  page,
}) => {
  await stubGuest(page);
  await page.setViewportSize(MOBILE_VIEWPORT);
  await page.goto(APP_ROUTES.PRIVACY);

  const toggle = page.getByRole('button', { name: LEGAL_TEXTS.TOC_TITLE });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');

  const targetSection = PRIVACY_DOCUMENT.sections[5];
  await page
    .getByRole('navigation', { name: LEGAL_TEXTS.TOC_TITLE })
    .getByRole('link', { name: targetSection.heading })
    .click();

  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page).toHaveURL(new RegExp(`${APP_ROUTES.PRIVACY}#${targetSection.id}$`));
  const mobileHeadingBox = await page
    .getByRole('heading', { level: 2, name: targetSection.heading })
    .boundingBox();
  expect(mobileHeadingBox?.y ?? 0).toBeGreaterThanOrEqual(56);

  await page.setViewportSize(DESKTOP_VIEWPORT);
  await page.goto(APP_ROUTES.HOME);
  await page.locator('footer').getByRole('link', { name: UI_TEXTS.TERMS_TITLE }).click();
  await expect(page).toHaveURL(new RegExp(`${APP_ROUTES.TERMS}$`));

  await page.getByRole('banner').getByRole('link', { name: 'Как это работает' }).click();
  await expect(page).toHaveURL(new RegExp(`/#${LANDING_SECTION_ID.HOW_IT_WORKS}$`));
  await expect(
    page.getByRole('heading', { level: 1, name: LANDING_TEXTS.HERO_TITLE }),
  ).toBeVisible();

  await page.goto(APP_ROUTES.PRIVACY);
  await page.getByRole('link', { name: LEGAL_TEXTS.BACK_HOME, exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('should keep authenticated client on legal page without PendingCheckoutRoute redirect or dropping draft', async ({
  page,
}) => {
  await stubSession(page, ROLE.CLIENT);
  await stubAppSocket(page);
  await stubMapbox(page);

  await page.addInitScript((storageKey) => {
    sessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: {
          route: null,
          package: null,
          apartments: null,
          recipient: null,
          pendingCheckout: true,
          ownerId: 990007,
        },
        version: 0,
      }),
    );
  }, ORDER_DRAFT_STORAGE_KEY);

  await page.goto(APP_ROUTES.TERMS);
  await expect(page).toHaveURL(new RegExp(`${APP_ROUTES.TERMS}$`));
  await expect(
    page.getByRole('link', { name: LEGAL_TEXTS.SUPPORT_LINK_LABEL, exact: true }),
  ).toHaveAttribute('href', APP_ROUTES.SUPPORT);

  await page.reload();
  await expect(page).toHaveURL(new RegExp(`${APP_ROUTES.TERMS}$`));

  const stored = await page.evaluate(
    (storageKey) => sessionStorage.getItem(storageKey),
    ORDER_DRAFT_STORAGE_KEY,
  );
  expect(stored).not.toBeNull();
  expect(JSON.parse(stored ?? '{}').state?.pendingCheckout).toBe(true);
});
