import { expect, type Page, test } from '@playwright/test';
import { AUTH_LINK_TEXTS } from '../../src/pages/auth/config/auth-link-texts';
import { API_BASE_PATH, AUTH_API_PATHS, OAUTH_LINK_ERROR_CODES } from '../../src/shared/api';
import { APP_ROUTES } from '../../src/shared/routes';

async function stubGuestSession(page: Page): Promise<void> {
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.ME}`, (route) =>
    route.fulfill({ status: 401, json: { message: 'Unauthorized' } }),
  );
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.REFRESH}`, (route) =>
    route.fulfill({ status: 401, json: { message: 'Unauthorized' } }),
  );
}

test('should show delivery failure state without success message and allow retry', async ({
  page,
}) => {
  await stubGuestSession(page);
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.OAUTH_LINK_PENDING}`, (route) =>
    route.fulfill({
      json: {
        provider: 'google',
        confirmationMethod: 'otp',
        maskedEmail: 'm***a@gmail.com',
        expiresAt,
        otpSent: false,
        otpSentAt: new Date(Date.now() - 65_000).toISOString(),
        resendAvailableAt: new Date(Date.now() - 5_000).toISOString(),
        otpDeliveryFailed: true,
      },
    }),
  );
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.OAUTH_LINK_OTP_REQUEST}`, (route) =>
    route.fulfill({
      json: {
        message: 'Sent',
        expiresAt,
        otpSentAt: new Date().toISOString(),
        resendAvailableAt: new Date(Date.now() + 60_000).toISOString(),
      },
    }),
  );

  await page.goto(`${APP_ROUTES.AUTH_LINK}?provider=google`);
  await expect(page.getByText(AUTH_LINK_TEXTS.OTP_DELIVERY_FAILED)).toBeVisible();
  await expect(page.getByText(AUTH_LINK_TEXTS.OTP_SENT_DESCRIPTION('m***a@gmail.com'))).toHaveCount(
    0,
  );

  await page.getByRole('button', { name: AUTH_LINK_TEXTS.OTP_SEND }).click();
  await expect(
    page.getByText(AUTH_LINK_TEXTS.OTP_SENT_DESCRIPTION('m***a@gmail.com')),
  ).toBeVisible();
  await expect(page.locator('input[inputmode="numeric"]').first()).toBeFocused();
});

test('should handle verify-email-first, expired link and explicit cancellation', async ({
  page,
}) => {
  await stubGuestSession(page);
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.OAUTH_LINK_PENDING}`, (route) =>
    route.fulfill({
      json: {
        provider: 'google',
        confirmationMethod: 'verify_email_first',
        maskedEmail: 'm***a@gmail.com',
        expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
        otpSent: false,
        otpSentAt: null,
        resendAvailableAt: null,
        otpDeliveryFailed: false,
      },
    }),
  );
  let cancelled = 0;
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.OAUTH_LINK_CANCEL}`, (route) => {
    cancelled += 1;
    return route.fulfill({ status: 204, body: '' });
  });

  await page.goto(`${APP_ROUTES.AUTH_LINK}?provider=google`);
  await expect(page.getByText(AUTH_LINK_TEXTS.VERIFY_EMAIL_DESCRIPTION('google'))).toBeVisible();
  await page.getByRole('button', { name: AUTH_LINK_TEXTS.RETURN_TO_LOGIN }).click();
  await expect(page).toHaveURL(APP_ROUTES.AUTH);
  expect(cancelled).toBe(1);

  await page.unroute(`**${API_BASE_PATH}${AUTH_API_PATHS.OAUTH_LINK_PENDING}`);
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.OAUTH_LINK_PENDING}`, (route) =>
    route.fulfill({
      status: 401,
      json: { code: OAUTH_LINK_ERROR_CODES.PENDING_EXPIRED, message: 'Expired' },
    }),
  );
  await page.goto(`${APP_ROUTES.AUTH_LINK}?provider=google`);
  await expect(page.getByRole('heading', { name: AUTH_LINK_TEXTS.EXPIRED_HEADING })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveText('Повторите вход через выбранный сервис.');
});
