import { expect, type Page, test } from '@playwright/test';
import { AUTH_TEXTS } from '../../src/pages/auth/config/texts';
import { FORGOT_PASSWORD_TEXTS } from '../../src/pages/forgot-password/config/texts';
import { SET_PASSWORD_TEXTS } from '../../src/pages/set-password/config/texts';
import { AUTH_API_PATHS } from '../../src/shared/api/endpoints/auth';
import { API_BASE_PATH, HTTP_STATUS } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { PASSWORD_LINK_KIND } from '../../src/shared/session/password-link';
import { completeRecoveryInUi, registerVerifiedClient } from '../support/password-recovery';
import { expectNoOverflow, fillPasswords, STAND_PASSWORD } from '../support/set-password';

const PHONE = { width: 375, height: 812 };
const RECOVERY_TOKEN = 'R'.repeat(43);
const RECOVERED_CLIENT_PASSWORD = 'Recovered-Client-2026!';
const GENERIC_MESSAGE =
  'Если аккаунт с таким email существует и может восстановить пароль, мы отправили письмо со ссылкой';

async function stubForgotPassword(page: Page, status = 200, message = GENERIC_MESSAGE) {
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.FORGOT_PASSWORD}`, (route) =>
    route.fulfill({ status, json: { message } }),
  );
}

test('should open forgot-password from sign-in and keep response enumeration-safe', async ({
  page,
}) => {
  await page.goto(APP_ROUTES.AUTH);
  await page.getByRole('link', { name: AUTH_TEXTS.FORGOT_PASSWORD }).click();
  await expect(page).toHaveURL(APP_ROUTES.FORGOT_PASSWORD);

  await stubForgotPassword(page);
  await page.getByRole('button', { name: FORGOT_PASSWORD_TEXTS.SUBMIT }).click();
  await expect(page.getByText(FORGOT_PASSWORD_TEXTS.EMAIL_REQUIRED, { exact: true })).toBeVisible();

  await page.getByLabel(FORGOT_PASSWORD_TEXTS.LABEL_EMAIL).fill('known@example.com');
  await page.getByRole('button', { name: FORGOT_PASSWORD_TEXTS.SUBMIT }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: FORGOT_PASSWORD_TEXTS.SENT_TITLE }),
  ).toBeVisible();
  await expect(
    page.getByText(FORGOT_PASSWORD_TEXTS.sentDescription('known@example.com')),
  ).toBeVisible();

  await page.getByRole('button', { name: FORGOT_PASSWORD_TEXTS.TRY_OTHER_EMAIL }).click();
  await page.getByLabel(FORGOT_PASSWORD_TEXTS.LABEL_EMAIL).fill('unknown@example.com');
  await page.getByRole('button', { name: FORGOT_PASSWORD_TEXTS.SUBMIT }).click();
  await expect(
    page.getByText(FORGOT_PASSWORD_TEXTS.sentDescription('unknown@example.com')),
  ).toBeVisible();

  await page.setViewportSize(PHONE);
  await expectNoOverflow(page);
  await page.getByRole('link', { name: FORGOT_PASSWORD_TEXTS.BACK_TO_LOGIN }).click();
  await expect(page).toHaveURL(APP_ROUTES.AUTH);
});

test('should show rate-limit message on forgot-password 429 response', async ({ page }) => {
  await page.goto(APP_ROUTES.FORGOT_PASSWORD);
  await stubForgotPassword(page, HTTP_STATUS.TOO_MANY_REQUESTS, 'Слишком много запросов');

  await page.getByLabel(FORGOT_PASSWORD_TEXTS.LABEL_EMAIL).fill('client@example.com');
  await page.getByRole('button', { name: FORGOT_PASSWORD_TEXTS.SUBMIT }).click();

  await expect(page.getByRole('alert')).toHaveText('Слишком много запросов');
});

test('should complete self-service recovery and sign into role cabinet', async ({ page }) => {
  await page.route(
    `**${API_BASE_PATH}${AUTH_API_PATHS.PASSWORD_LINKS}/${RECOVERY_TOKEN}`,
    (route) => {
      if (route.request().method() === 'GET') {
        return route.fulfill({
          json: {
            kind: PASSWORD_LINK_KIND.RECOVERY,
            firstName: 'Мария',
            email: 'maria@example.com',
            role: ROLE.CLIENT,
          },
        });
      }

      return route.fulfill({
        json: {
          userId: 42,
          firstName: 'Мария',
          lastName: 'Иванова',
          email: 'maria@example.com',
          phone: '+375291112233',
          role: ROLE.CLIENT,
          emailVerified: true,
          avatarUrl: null,
        },
      });
    },
  );

  await page.goto(`/set-password/${RECOVERY_TOKEN}`);
  await page.setViewportSize(PHONE);
  await expect(
    page.getByRole('heading', { level: 1, name: SET_PASSWORD_TEXTS.RECOVERY_TITLE }),
  ).toBeVisible();
  await expect(
    page.getByText(
      'Мария, придумайте новый пароль для входа в SwiftDrop. Ссылка действует 30 минут.',
    ),
  ).toBeVisible();
  await expectNoOverflow(page);

  await fillPasswords(page, STAND_PASSWORD);
  await page.getByRole('button', { name: SET_PASSWORD_TEXTS.RECOVERY_SUBMIT }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: SET_PASSWORD_TEXTS.RECOVERY_SUCCESS_TITLE }),
  ).toBeVisible();

  await page.getByRole('link', { name: SET_PASSWORD_TEXTS.RECOVERY_SUCCESS_ACTION }).click();
  await expect(page).toHaveURL(APP_ROUTES.ORDERS);
});

test('should complete real self-service recovery for verified client against backend stand', async ({
  page,
  request,
}) => {
  const client = await registerVerifiedClient(request);

  await completeRecoveryInUi(page, {
    email: client.email,
    oldPassword: client.password,
    newPassword: RECOVERED_CLIENT_PASSWORD,
    expectedHomeUrl: APP_ROUTES.ORDERS,
  });
});
