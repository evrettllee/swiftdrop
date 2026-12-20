import { expect, type Page, test } from '@playwright/test';
import { AUTH_LINK_TEXTS } from '../../src/pages/auth/config/auth-link-texts';
import { API_BASE_PATH, AUTH_API_PATHS, OAUTH_LINK_ERROR_CODES } from '../../src/shared/api';
import { APP_ROUTES } from '../../src/shared/routes';
import { ROLE } from '../../src/shared/session';

const CLIENT_AUTH = {
  user: {
    userId: 101,
    firstName: 'Мария',
    lastName: 'Иванова',
    email: 'maria@gmail.com',
    phone: null,
    role: ROLE.CLIENT,
    emailVerified: true,
    avatarUrl: null,
  },
};

async function stubGuestSession(page: Page): Promise<void> {
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.ME}`, (route) =>
    route.fulfill({ status: 401, json: { message: 'Unauthorized' } }),
  );
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.REFRESH}`, (route) =>
    route.fulfill({ status: 401, json: { message: 'Unauthorized' } }),
  );
}

test('should confirm trusted Google linking by explicit consent without password', async ({
  page,
}) => {
  await stubGuestSession(page);
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.OAUTH_LINK_PENDING}`, (route) =>
    route.fulfill({
      json: {
        provider: 'google',
        confirmationMethod: 'consent',
        expiresAt: '2026-12-18T12:10:00.000Z',
      },
    }),
  );
  let consentCalls = 0;
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.OAUTH_LINK_CONSENT}`, (route) => {
    consentCalls += 1;
    return route.fulfill({ json: CLIENT_AUTH });
  });

  await page.goto(`${APP_ROUTES.AUTH_LINK}?provider=google`);
  await expect(
    page.getByRole('heading', { name: AUTH_LINK_TEXTS.CONNECT_HEADING('google') }),
  ).toBeVisible();
  await expect(page.getByText(AUTH_LINK_TEXTS.CONSENT_DESCRIPTION)).toBeVisible();
  await expect(page.locator('input[type="password"]')).toHaveCount(0);

  await page.getByRole('button', { name: AUTH_LINK_TEXTS.SUBMIT_CONNECT }).click();
  await expect(page).toHaveURL(APP_ROUTES.ORDERS);
  expect(consentCalls).toBe(1);
});

test('should confirm Yandex linking with OTP, handle invalid code and cooldown', async ({
  page,
}) => {
  await stubGuestSession(page);
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.OAUTH_LINK_PENDING}`, (route) =>
    route.fulfill({
      json: {
        provider: 'yandex',
        confirmationMethod: 'otp',
        expiresAt: '2026-12-18T12:10:00.000Z',
      },
    }),
  );
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.OAUTH_LINK_OTP_REQUEST}`, (route) =>
    route.fulfill({ json: { message: 'OTP sent', expiresAt: '2026-12-18T12:10:00.000Z' } }),
  );
  let otpCalls = 0;
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.OAUTH_LINK_OTP_CONFIRM}`, (route) => {
    otpCalls += 1;
    if (otpCalls === 1) {
      return route.fulfill({
        status: 400,
        json: { code: OAUTH_LINK_ERROR_CODES.INVALID_OTP, message: 'Bad code' },
      });
    }
    return route.fulfill({ json: CLIENT_AUTH });
  });

  await page.goto(`${APP_ROUTES.AUTH_LINK}?provider=yandex`);
  await expect(
    page.getByRole('heading', { name: AUTH_LINK_TEXTS.OTP_HEADING('yandex') }),
  ).toBeVisible();
  await expect(page.getByText(AUTH_LINK_TEXTS.OTP_DESCRIPTION)).toBeVisible();

  await page.getByRole('button', { name: AUTH_LINK_TEXTS.OTP_SEND }).click();
  await expect(page.getByText(AUTH_LINK_TEXTS.OTP_SENT_DESCRIPTION)).toBeVisible();
  await expect(page.getByRole('button', { name: /Отправить повторно через/ })).toBeDisabled();
  await expect(page.locator('input[inputmode="numeric"]').first()).toBeFocused();

  await page.locator('input[inputmode="numeric"]').first().fill('000000');
  await page.getByRole('button', { name: AUTH_LINK_TEXTS.SUBMIT_CONNECT }).click();
  await expect(
    page.getByText('Неверный код подтверждения. Проверьте письмо и попробуйте ещё раз.'),
  ).toBeVisible();

  await page.locator('input[inputmode="numeric"]').first().fill('123456');
  await page.getByRole('button', { name: AUTH_LINK_TEXTS.SUBMIT_CONNECT }).click();
  await expect(page).toHaveURL(APP_ROUTES.ORDERS);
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
        expiresAt: '2026-12-18T12:10:00.000Z',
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
      status: 404,
      json: { code: OAUTH_LINK_ERROR_CODES.PENDING_EXPIRED, message: 'Expired' },
    }),
  );
  await page.goto(`${APP_ROUTES.AUTH_LINK}?provider=google`);
  await expect(
    page.getByText('Время подтверждения истекло. Повторите вход через выбранный сервис.'),
  ).toBeVisible();
});
