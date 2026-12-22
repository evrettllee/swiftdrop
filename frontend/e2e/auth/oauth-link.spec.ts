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

function pendingPayload(provider: 'google' | 'yandex', overrides: Record<string, unknown> = {}) {
  const now = Date.now();
  return {
    provider,
    confirmationMethod: 'otp',
    maskedEmail: provider === 'google' ? 'm***a@gmail.com' : 'm***a@yandex.ru',
    expiresAt: new Date(now + 10 * 60_000).toISOString(),
    otpSent: true,
    otpSentAt: new Date(now).toISOString(),
    resendAvailableAt: new Date(now + 60_000).toISOString(),
    otpDeliveryFailed: false,
    ...overrides,
  };
}

async function stubGuestSession(page: Page): Promise<void> {
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.ME}`, (route) =>
    route.fulfill({ status: 401, json: { message: 'Unauthorized' } }),
  );
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.REFRESH}`, (route) =>
    route.fulfill({ status: 401, json: { message: 'Unauthorized' } }),
  );
}

test('should show immediate OTP screen for Google without consent screen or password field', async ({
  page,
}) => {
  await stubGuestSession(page);
  let otpRequests = 0;
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.OAUTH_LINK_PENDING}`, (route) =>
    route.fulfill({ json: pendingPayload('google') }),
  );
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.OAUTH_LINK_OTP_REQUEST}`, (route) => {
    otpRequests += 1;
    return route.fulfill({ json: { message: 'Sent', ...pendingPayload('google') } });
  });
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.OAUTH_LINK_OTP_CONFIRM}`, (route) =>
    route.fulfill({ json: CLIENT_AUTH }),
  );

  await page.goto(`${APP_ROUTES.AUTH_LINK}?provider=yandex`);
  const heading = page.getByRole('heading', { name: AUTH_LINK_TEXTS.CONFIRM_SIGN_IN_HEADING });
  await expect(heading).toBeVisible();
  await expect(heading.locator('svg')).toHaveCount(0);
  expect(await heading.evaluate((el) => el.previousElementSibling === null)).toBe(true);
  await expect(
    page.getByText(AUTH_LINK_TEXTS.OTP_SENT_DESCRIPTION('m***a@gmail.com')),
  ).toBeVisible();
  await expect(page.getByText(AUTH_LINK_TEXTS.PROVIDER_FUTURE_SIGN_IN('google'))).toBeVisible();
  await expect(page.getByText('Подключение Google')).toHaveCount(0);
  await expect(page.getByText('Подключить и войти')).toHaveCount(0);
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: AUTH_LINK_TEXTS.OTP_SEND })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Отправить повторно через/ })).toBeDisabled();
  await expect(page.locator('input[inputmode="numeric"]').first()).toBeFocused();

  await page.reload();
  await expect(
    page.getByText(AUTH_LINK_TEXTS.OTP_SENT_DESCRIPTION('m***a@gmail.com')),
  ).toBeVisible();
  expect(otpRequests).toBe(0);

  const submitButton = page.getByRole('button', { name: AUTH_LINK_TEXTS.SUBMIT_SIGN_IN });
  await expect(submitButton).toBeDisabled();
  await page.locator('input[inputmode="numeric"]').first().fill('123456');
  await expect(submitButton).toBeEnabled();
  await submitButton.click();
  await expect(page).toHaveURL(APP_ROUTES.ORDERS);
});

test('should confirm Yandex OTP, handle invalid code, and clear stale code on resend', async ({
  page,
}) => {
  await stubGuestSession(page);
  let state = pendingPayload('yandex', {
    resendAvailableAt: new Date(Date.now() - 1_000).toISOString(),
  });
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.OAUTH_LINK_PENDING}`, (route) =>
    route.fulfill({ json: state }),
  );
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.OAUTH_LINK_OTP_REQUEST}`, (route) => {
    const now = Date.now();
    state = pendingPayload('yandex', {
      otpSentAt: new Date(now).toISOString(),
      resendAvailableAt: new Date(now + 60_000).toISOString(),
    });
    return route.fulfill({ json: { message: 'Sent', ...state } });
  });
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
  await expect(page.getByText(AUTH_LINK_TEXTS.PROVIDER_FUTURE_SIGN_IN('yandex'))).toBeVisible();
  await expect(
    page.getByRole('heading', { name: AUTH_LINK_TEXTS.CONFIRM_SIGN_IN_HEADING }).locator('svg'),
  ).toHaveCount(0);

  const otpInput = page.locator('input[inputmode="numeric"]').first();
  await otpInput.fill('000000');
  await page.getByRole('button', { name: AUTH_LINK_TEXTS.SUBMIT_SIGN_IN }).click();
  await expect(
    page.getByText('Неверный код подтверждения. Проверьте письмо и попробуйте ещё раз.'),
  ).toBeVisible();
  await expect(otpInput).toBeFocused();

  await page.getByRole('button', { name: AUTH_LINK_TEXTS.OTP_RESEND }).click();
  await expect(otpInput).toHaveValue('');
  await expect(page.getByRole('button', { name: /Отправить повторно через/ })).toBeDisabled();

  await otpInput.fill('654321');
  await page.getByRole('button', { name: AUTH_LINK_TEXTS.SUBMIT_SIGN_IN }).click();
  await expect(page).toHaveURL(APP_ROUTES.ORDERS);
});
