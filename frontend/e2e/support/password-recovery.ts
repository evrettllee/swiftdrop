import { type APIRequestContext, expect, type Page } from '@playwright/test';
import { AUTH_TEXTS } from '../../src/pages/auth/config/texts';
import { FORGOT_PASSWORD_TEXTS } from '../../src/pages/forgot-password/config/texts';
import { SET_PASSWORD_TEXTS } from '../../src/pages/set-password/config/texts';
import { AUTH_API_PATHS } from '../../src/shared/api/endpoints/auth';
import {
  API_BASE_PATH,
  CSRF_HEADER_NAME,
  CSRF_HEADER_VALUE,
} from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { paceStandLogin } from './admin/admin-pace';
import { registerClient, type TestClient } from './client/client';
import { fillPasswords, loginStatus, openSetPassword } from './set-password';

type E2eMailResponse = {
  subject: string;
  text: string;
  link: string | null;
  code: string | null;
};

const CSRF_HEADERS = { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE };
const E2E_MAIL_LAST_PATH = `${API_BASE_PATH}/e2e/mails/last`;
const RECOVERY_MAIL_SUBJECT = 'Восстановление пароля SwiftDrop';
const LOGOUT_DIALOG_TITLE = 'Выйти из аккаунта?';
const LOGOUT_BUTTON_TEXT = 'Выйти';
export const OUTDATED_INVITE_WORDING = /72 час|администратор|приглашен/i;

export async function waitForLastMail(
  request: APIRequestContext,
  email: string,
  expectedSubject?: string,
): Promise<E2eMailResponse> {
  let latest: E2eMailResponse | null = null;

  await expect
    .poll(async () => {
      const response = await request.get(E2E_MAIL_LAST_PATH, { params: { to: email } });

      if (!response.ok()) {
        return false;
      }

      const body = (await response.json()) as E2eMailResponse;

      if (expectedSubject !== undefined && body.subject !== expectedSubject) {
        return false;
      }

      latest = body;

      return true;
    })
    .toBe(true);

  if (latest === null) {
    throw new Error(`Expected mail for ${email}`);
  }

  return latest;
}

export async function registerVerifiedClient(request: APIRequestContext): Promise<TestClient> {
  const client = await registerClient(request);
  const mail = await waitForLastMail(request, client.email);

  if (mail.code === null) {
    throw new Error('Expected verification code in mail');
  }

  const response = await request.post(
    `${API_BASE_PATH}${AUTH_API_PATHS.EMAIL_VERIFICATION_CONFIRM}`,
    {
      headers: CSRF_HEADERS,
      data: { code: mail.code },
    },
  );

  expect(response.ok(), await response.text()).toBe(true);

  return client;
}

export async function expectNeutralInvalidLink(page: Page): Promise<void> {
  await expect(
    page.getByRole('heading', { level: 1, name: SET_PASSWORD_TEXTS.INVALID_TITLE }),
  ).toBeVisible();
  await expect(page.getByText(SET_PASSWORD_TEXTS.INVALID_TEXT)).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText(OUTDATED_INVITE_WORDING);
}

export async function completeRecoveryInUi(
  page: Page,
  options: {
    email: string;
    oldPassword: string;
    newPassword: string;
    expectedHomeUrl: string;
  },
): Promise<void> {
  const { email, oldPassword, newPassword, expectedHomeUrl } = options;

  await page.goto(APP_ROUTES.FORGOT_PASSWORD);
  await page.getByLabel(FORGOT_PASSWORD_TEXTS.LABEL_EMAIL).fill(email);
  await page.getByRole('button', { name: FORGOT_PASSWORD_TEXTS.SUBMIT }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: FORGOT_PASSWORD_TEXTS.SENT_TITLE }),
  ).toBeVisible();

  const mail = await waitForLastMail(page.request, email, RECOVERY_MAIL_SUBJECT);
  const token = mail.link ? new URL(mail.link).pathname.split('/').pop() : undefined;

  if (!token) {
    throw new Error('Expected recovery token in mail link');
  }

  await openSetPassword(page, token);
  await expect(
    page.getByRole('heading', { level: 1, name: SET_PASSWORD_TEXTS.RECOVERY_TITLE }),
  ).toBeVisible();
  await fillPasswords(page, newPassword);
  await page.getByRole('button', { name: SET_PASSWORD_TEXTS.RECOVERY_SUBMIT }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: SET_PASSWORD_TEXTS.RECOVERY_SUCCESS_TITLE }),
  ).toBeVisible();

  await page.getByRole('link', { name: SET_PASSWORD_TEXTS.RECOVERY_SUCCESS_ACTION }).click();
  await expect(page).toHaveURL(expectedHomeUrl);

  await page
    .locator('aside')
    .getByRole('button', { name: LOGOUT_BUTTON_TEXT, exact: true })
    .click();
  const dialog = page.getByRole('dialog', { name: LOGOUT_DIALOG_TITLE });
  await dialog.getByRole('button', { name: LOGOUT_BUTTON_TEXT, exact: true }).click();
  await expect(page).toHaveURL(APP_ROUTES.AUTH);

  await paceStandLogin();
  expect(await loginStatus(email, oldPassword)).toBe(401);

  await paceStandLogin();
  await page.getByLabel(AUTH_TEXTS.LABEL_EMAIL).fill(email);
  await page.getByLabel(AUTH_TEXTS.LABEL_PASSWORD, { exact: true }).fill(newPassword);
  await page.getByRole('button', { name: AUTH_TEXTS.SUBMIT_LOGIN }).click();
  await expect(page).toHaveURL(expectedHomeUrl);

  await openSetPassword(page, token);
  await expectNeutralInvalidLink(page);
}
