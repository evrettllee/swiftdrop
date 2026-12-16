import { expect, type Page, test } from '@playwright/test';
import { PRIVACY_DOCUMENT } from '../../src/pages/legal/config/privacy';
import { TERMS_DOCUMENT } from '../../src/pages/legal/config/terms';
import { LEGAL_TEXTS } from '../../src/pages/legal/config/texts';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { AUTH_API_PATHS } from '../../src/shared/api/endpoints/auth';
import { THEME_TEXTS, UI_TEXTS } from '../../src/shared/config/texts';
import { APP_ROUTES } from '../../src/shared/routes';
import { expectNoOverflow } from '../support/collapsible-sidebar';
import { stubMapbox } from '../support/mapbox';

const NARROW_VIEWPORT = { width: 320, height: 720 };
const MOBILE_VIEWPORT = { width: 375, height: 812 };
const DESKTOP_VIEWPORT = { width: 1440, height: 900 };
const TRANSITION_BELOW_VIEWPORT = { width: 1599, height: 900 };
const WIDE_VIEWPORT = { width: 1600, height: 900 };
const FULL_HD_VIEWPORT = { width: 1920, height: 1080 };
const PLACEHOLDER_TEXT = 'Страница появится позже';

async function stubGuest(page: Page): Promise<void> {
  await stubMapbox(page);
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.ME}`, (route) =>
    route.fulfill({ status: 401, json: { message: 'Требуется авторизация' } }),
  );
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.REFRESH}`, (route) =>
    route.fulfill({ status: 401, json: { message: 'Требуется авторизация' } }),
  );
}

test('should render legal documents, revision date, back button alignment and themes without overflow', async ({
  page,
}) => {
  await stubGuest(page);

  for (const [route, document] of [
    [APP_ROUTES.TERMS, TERMS_DOCUMENT],
    [APP_ROUTES.PRIVACY, PRIVACY_DOCUMENT],
  ] as const) {
    await page.setViewportSize(NARROW_VIEWPORT);
    await page.goto(route);

    await expect(page.getByRole('heading', { level: 1, name: document.title })).toBeVisible();
    await expect(
      page.getByText(`${LEGAL_TEXTS.LAST_UPDATED_PREFIX} ${document.updatedAt}`),
    ).toBeVisible();
    await expect(page.getByText(PLACEHOLDER_TEXT)).toHaveCount(0);
    await expectNoOverflow(page, NARROW_VIEWPORT.width);

    await page.setViewportSize(MOBILE_VIEWPORT);
    await expectNoOverflow(page, MOBILE_VIEWPORT.width);

    await page.setViewportSize(DESKTOP_VIEWPORT);
    await expectNoOverflow(page, DESKTOP_VIEWPORT.width);

    const logoBox = await page
      .getByRole('banner')
      .getByRole('link', { name: UI_TEXTS.LOGO_LABEL })
      .boundingBox();
    const backBox = await page
      .getByRole('link', { name: LEGAL_TEXTS.BACK_HOME, exact: true })
      .boundingBox();
    expect(Math.abs((logoBox?.x ?? 0) - (backBox?.x ?? 100))).toBeLessThanOrEqual(2);

    await page.getByRole('button', { name: THEME_TEXTS.SWITCH_TO_DARK }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: document.title })).toBeVisible();
    await page.getByRole('button', { name: THEME_TEXTS.SWITCH_TO_LIGHT }).click();
  }
});

test('should navigate desktop table of contents, direct section URLs, browser history and active bottom section', async ({
  page,
}) => {
  await stubGuest(page);
  await page.setViewportSize(DESKTOP_VIEWPORT);
  await page.goto(APP_ROUTES.TERMS);

  const desktopNav = page.getByRole('complementary').getByRole('navigation', {
    name: LEGAL_TEXTS.TOC_TITLE,
  });
  const pricingSection = TERMS_DOCUMENT.sections[4];
  const lastSection = TERMS_DOCUMENT.sections[TERMS_DOCUMENT.sections.length - 1];

  await desktopNav.getByRole('link', { name: pricingSection.heading }).click();
  await expect(page).toHaveURL(new RegExp(`${APP_ROUTES.TERMS}#${pricingSection.id}$`));
  await expect(desktopNav.getByRole('link', { name: pricingSection.heading })).toHaveAttribute(
    'aria-current',
    'location',
  );

  await desktopNav.getByRole('link', { name: lastSection.heading }).click();
  await expect(page).toHaveURL(new RegExp(`${APP_ROUTES.TERMS}#${lastSection.id}$`));
  await expect(desktopNav.getByRole('link', { name: lastSection.heading })).toHaveAttribute(
    'aria-current',
    'location',
  );

  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`${APP_ROUTES.TERMS}#${pricingSection.id}$`));

  const paymentsSection = TERMS_DOCUMENT.sections[5];
  await page.goto(`${APP_ROUTES.TERMS}#${paymentsSection.id}`);
  await expect(desktopNav.getByRole('link', { name: paymentsSection.heading })).toHaveAttribute(
    'aria-current',
    'location',
  );
  const headingBox = await page
    .getByRole('heading', { level: 2, name: paymentsSection.heading })
    .boundingBox();
  expect(headingBox?.y ?? 0).toBeGreaterThanOrEqual(64);
});

async function expectWideGutterLayout(page: Page, title: string, width: number): Promise<void> {
  const backLink = page.getByRole('link', { name: LEGAL_TEXTS.BACK_HOME, exact: true });
  await expect(backLink).toBeVisible();
  await page.evaluate(() => document.fonts.ready);

  const logoBox = await page
    .getByRole('banner')
    .getByRole('link', { name: UI_TEXTS.LOGO_LABEL })
    .boundingBox();
  const h1Box = await page.getByRole('heading', { level: 1, name: title }).boundingBox();
  const backBox = await backLink.boundingBox();

  expect(logoBox).not.toBeNull();
  expect(h1Box).not.toBeNull();
  expect(backBox).not.toBeNull();

  if (logoBox === null || h1Box === null || backBox === null) {
    return;
  }

  expect(Math.abs(logoBox.x - h1Box.x)).toBeLessThanOrEqual(2);
  expect(backBox.x).toBeGreaterThanOrEqual(16);
  const gap = h1Box.x - (backBox.x + backBox.width);
  expect(gap).toBeGreaterThanOrEqual(28);
  expect(gap).toBeLessThanOrEqual(36);
  expect(Math.abs(backBox.y - h1Box.y)).toBeLessThanOrEqual(4);
  await expectNoOverflow(page, width);
}

test('should place back button in left gutter on wide desktop screens without fixing it', async ({
  page,
}) => {
  await stubGuest(page);
  await page.setViewportSize(TRANSITION_BELOW_VIEWPORT);
  await page.goto(APP_ROUTES.TERMS);

  const stackedH1 = await page
    .getByRole('heading', { level: 1, name: TERMS_DOCUMENT.title })
    .boundingBox();
  const stackedBack = await page
    .getByRole('link', { name: LEGAL_TEXTS.BACK_HOME, exact: true })
    .boundingBox();
  expect((stackedBack?.y ?? 0) + (stackedBack?.height ?? 0)).toBeLessThan(stackedH1?.y ?? 0);

  for (const route of [APP_ROUTES.TERMS, APP_ROUTES.PRIVACY] as const) {
    const title = route === APP_ROUTES.TERMS ? TERMS_DOCUMENT.title : PRIVACY_DOCUMENT.title;
    await page.setViewportSize(WIDE_VIEWPORT);
    await page.goto(route);
    await expectWideGutterLayout(page, title, WIDE_VIEWPORT.width);

    const wideH1 = await page.getByRole('heading', { level: 1, name: title }).boundingBox();
    expect(wideH1?.y ?? 999).toBeLessThan(stackedH1?.y ?? 0);

    await page.setViewportSize(FULL_HD_VIEWPORT);
    await expectWideGutterLayout(page, title, FULL_HD_VIEWPORT.width);
  }

  await page.evaluate(() => window.scrollTo(0, 600));
  const scrolledBack = await page
    .getByRole('link', { name: LEGAL_TEXTS.BACK_HOME, exact: true })
    .boundingBox();
  expect(scrolledBack?.y ?? 0).toBeLessThan(0);
});
