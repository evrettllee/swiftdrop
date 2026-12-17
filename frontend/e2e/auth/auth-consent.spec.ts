import { expect, type Page, test } from '@playwright/test';
import { AUTH_TEXTS } from '../../src/pages/auth/config/texts';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { AUTH_API_PATHS } from '../../src/shared/api/endpoints/auth';
import { UI_TEXTS } from '../../src/shared/config/texts';
import { APP_ROUTES, LANDING_SIGN_UP_ROUTE } from '../../src/shared/routes';

const DESKTOP_VIEWPORT = { width: 1440, height: 900 };
const MOBILE_VIEWPORT = { width: 375, height: 812 };

async function stubGuestAuth(page: Page): Promise<void> {
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.ME}`, (route) =>
    route.fulfill({ status: 401, json: { message: 'Требуется авторизация' } }),
  );
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.REFRESH}`, (route) =>
    route.fulfill({ status: 401, json: { message: 'Требуется авторизация' } }),
  );
}

test('should show OAuth consent notice exclusively on login tab and preserve registration checkbox', async ({
  page,
}) => {
  await stubGuestAuth(page);
  await page.setViewportSize(DESKTOP_VIEWPORT);
  await page.goto(APP_ROUTES.AUTH);

  const consentText = page.getByText(AUTH_TEXTS.OAUTH_CONSENT);
  await expect(consentText).toBeVisible();
  await expect(
    page.getByText(
      `${AUTH_TEXTS.OAUTH_CONSENT} ${AUTH_TEXTS.TERMS_LINK} ${AUTH_TEXTS.AND} ${AUTH_TEXTS.PRIVACY_LINK}.`,
    ),
  ).toBeVisible();

  const loginTermsLink = page.getByRole('link', { name: AUTH_TEXTS.TERMS_LINK });
  const loginPrivacyLink = page.getByRole('link', { name: AUTH_TEXTS.PRIVACY_LINK });
  await expect(loginTermsLink).toHaveAttribute('href', APP_ROUTES.TERMS);
  await expect(loginTermsLink).toHaveAttribute('target', '_blank');
  await expect(loginPrivacyLink).toHaveAttribute('href', APP_ROUTES.PRIVACY);
  await expect(loginPrivacyLink).toHaveAttribute('target', '_blank');

  await page.setViewportSize(MOBILE_VIEWPORT);
  const consentBox = await consentText.boundingBox();
  expect(consentBox).not.toBeNull();
  expect((consentBox?.width ?? 0) > 250).toBe(true);

  await page.getByRole('tab', { name: AUTH_TEXTS.TAB_REGISTER }).click();
  await expect(consentText).toHaveCount(0);

  const checkbox = page.getByRole('checkbox');
  await expect(checkbox).toBeVisible();
  await expect(page.getByRole('link', { name: AUTH_TEXTS.TERMS_LINK })).toHaveCount(1);
  await expect(page.getByRole('link', { name: AUTH_TEXTS.PRIVACY_LINK })).toHaveCount(1);
});

test('should open legal links from registration checkbox in new tab without losing entered form values', async ({
  page,
}) => {
  await stubGuestAuth(page);
  await page.goto(LANDING_SIGN_UP_ROUTE);

  await expect(page.getByText(AUTH_TEXTS.OAUTH_CONSENT)).toHaveCount(0);

  const firstNameInput = page.getByLabel(AUTH_TEXTS.LABEL_FIRST_NAME, { exact: true });
  const emailInput = page.getByLabel(AUTH_TEXTS.LABEL_EMAIL, { exact: true });
  await firstNameInput.fill('Ирина');
  await emailInput.fill('irina@example.com');

  const termsLink = page.getByRole('link', { name: AUTH_TEXTS.TERMS_LINK });
  await expect(termsLink).toHaveAttribute('href', APP_ROUTES.TERMS);
  await expect(termsLink).toHaveAttribute('target', '_blank');

  const popupPromise = page.waitForEvent('popup');
  await termsLink.click();
  const popup = await popupPromise;
  await popup.waitForLoadState();
  await expect(popup).toHaveURL(new RegExp(`${APP_ROUTES.TERMS}$`));
  await expect(popup.getByRole('heading', { level: 1, name: UI_TEXTS.TERMS_TITLE })).toBeVisible();
  await popup.close();

  await expect(firstNameInput).toHaveValue('Ирина');
  await expect(emailInput).toHaveValue('irina@example.com');
});
