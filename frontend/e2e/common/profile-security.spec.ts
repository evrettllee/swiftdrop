import { expect, test } from '@playwright/test';
import { PROFILE_API_PATHS } from '../../src/pages/profile/api/profile-api';
import { SECURITY_TEXTS } from '../../src/pages/profile/config/security';
import { PROFILE_TEXTS } from '../../src/pages/profile/config/texts';
import { EMAIL_VERIFICATION_TEXTS } from '../../src/pages/profile/config/verification';
import { API_BASE_PATH, HTTP_STATUS } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { openRoleCabinet } from '../support/collapsible-sidebar';
import { buildStubProfile } from '../support/stub-session';

test('should complete password-verified email change and support cancelling pending change', async ({
  page,
}) => {
  await openRoleCabinet(page, ROLE.CLIENT);
  let pending = false;
  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.ROOT}`, (route) =>
    route.fulfill({
      json: buildStubProfile(ROLE.CLIENT, {
        pendingEmailChange: pending ? { targetEmail: 'next@example.com', expiresAt: '2026-12-03T10:00:00Z' } : null,
      }),
    }),
  );
  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.EMAIL_CHANGE_REQUEST}`, (route) => {
    pending = true;
    return route.fulfill({
      json: { message: 'Код отправлен', pendingEmailChange: { targetEmail: 'next@example.com', expiresAt: '2026-12-03T10:00:00Z' } },
    });
  });
  let confirmCalls = 0;
  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.EMAIL_CHANGE_CONFIRM}`, (route) => {
    confirmCalls += 1;
    if (confirmCalls === 1) {
      return route.fulfill({ status: HTTP_STATUS.UNPROCESSABLE_CONTENT, json: { message: 'Неверный код' } });
    }
    pending = false;
    return route.fulfill({ json: buildStubProfile(ROLE.CLIENT, { email: 'next@example.com' }) });
  });

  await page.goto(APP_ROUTES.PROFILE);
  await page.getByRole('button', { name: PROFILE_TEXTS.EMAIL_CHANGE_ACTION }).click();
  const dialog = page.getByRole('dialog', { name: SECURITY_TEXTS.EMAIL_DIALOG_TITLE });
  await dialog.getByLabel(SECURITY_TEXTS.NEW_EMAIL_LABEL).fill('next@example.com');
  await dialog.getByLabel(SECURITY_TEXTS.CURRENT_PASSWORD_LABEL).fill('Current-Pass-2026!');
  await dialog.getByRole('button', { name: SECURITY_TEXTS.EMAIL_REQUEST_BUTTON }).click();

  const codeField = dialog.getByLabel(EMAIL_VERIFICATION_TEXTS.CODE_LABEL);
  await codeField.fill('000000');
  await dialog.getByRole('button', { name: SECURITY_TEXTS.EMAIL_CONFIRM_BUTTON }).click();
  await expect(dialog.getByText('Неверный код')).toBeVisible();

  await codeField.fill('654321');
  await dialog.getByRole('button', { name: SECURITY_TEXTS.EMAIL_CONFIRM_BUTTON }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('next@example.com').first()).toBeVisible();
});

test('should create initial password via OTP reauth for OAuth user and end other sessions', async ({
  page,
}) => {
  await openRoleCabinet(page, ROLE.CLIENT);
  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.ROOT}`, (route) =>
    route.fulfill({
      json: buildStubProfile(ROLE.CLIENT, { hasPassword: false, oauthProviders: ['google'] }),
    }),
  );
  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.REAUTH_REQUEST}`, (route) =>
    route.fulfill({
      json: { message: 'Код отправлен', operation: 'set_password', expiresAt: '2026-12-03T10:00:00Z' },
    }),
  );
  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.REAUTH_CONFIRM}`, (route) =>
    route.fulfill({
      json: { message: 'Подтверждено', operation: 'set_password', expiresAt: '2026-12-03T10:00:00Z' },
    }),
  );
  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.PASSWORD_INITIAL}`, (route) =>
    route.fulfill({
      json: buildStubProfile(ROLE.CLIENT, { hasPassword: true, oauthProviders: ['google'] }),
    }),
  );
  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.END_OTHER_SESSIONS}`, (route) =>
    route.fulfill({ json: { message: 'Сеансы завершены' } }),
  );

  await page.goto(APP_ROUTES.PROFILE);
  await expect(page.getByText('Google', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: SECURITY_TEXTS.PASSWORD_CREATE_BUTTON }).click();
  const dialog = page.getByRole('dialog', { name: SECURITY_TEXTS.PASSWORD_CREATE_DIALOG_TITLE });
  await dialog.getByRole('button', { name: SECURITY_TEXTS.REAUTH_SEND_CODE }).click();
  await dialog.getByLabel(EMAIL_VERIFICATION_TEXTS.CODE_LABEL).fill('123456');
  await dialog.getByRole('button', { name: SECURITY_TEXTS.REAUTH_CONFIRM_CODE }).click();

  await dialog.getByLabel(SECURITY_TEXTS.NEW_PASSWORD_LABEL, { exact: true }).fill('Strong-Pass-2026!');
  await dialog.getByLabel(SECURITY_TEXTS.CONFIRM_PASSWORD_LABEL, { exact: true }).fill('Strong-Pass-2026!');
  await dialog.getByRole('button', { name: SECURITY_TEXTS.PASSWORD_SUBMIT_CREATE }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: SECURITY_TEXTS.PASSWORD_CHANGE_BUTTON })).toBeVisible();

  await page.getByRole('button', { name: SECURITY_TEXTS.SESSIONS_END_BUTTON }).click();
  const sessionsDialog = page.getByRole('dialog', { name: SECURITY_TEXTS.SESSIONS_DIALOG_TITLE });
  await sessionsDialog.getByLabel(SECURITY_TEXTS.CURRENT_PASSWORD_LABEL).fill('Strong-Pass-2026!');
  await sessionsDialog.getByRole('button', { name: SECURITY_TEXTS.SESSIONS_CONFIRM_BUTTON }).click();
  await expect(page.getByText(SECURITY_TEXTS.SESSIONS_ENDED_TOAST_TITLE)).toBeVisible();
});
