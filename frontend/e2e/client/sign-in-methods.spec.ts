import { expect, test } from '@playwright/test';
import { PROFILE_API_PATHS } from '../../src/pages/profile/api/profile-api';
import {
  PROFILE_OAUTH_ERROR_MESSAGES,
  SIGN_IN_METHODS_TEXTS,
} from '../../src/pages/profile/config/sign-in-methods';
import { API_BASE_PATH, OAUTH_LINK_ERROR_CODES } from '../../src/shared/api';
import { APP_ROUTES } from '../../src/shared/routes';
import { ROLE } from '../../src/shared/session';
import { openRoleCabinet } from '../support/collapsible-sidebar';
import { buildStubProfile, STUB_EMAIL, stubUnverifiedSession } from '../support/stub-session';

function futureIso(minutes = 10): string {
  return new Date(Date.now() + minutes * 60_000).toISOString();
}

test('should disconnect OAuth provider via OTP even when client has a password', async ({
  page,
}) => {
  await openRoleCabinet(page, ROLE.CLIENT);
  let profile = buildStubProfile(ROLE.CLIENT, {
    hasPassword: true,
    oauthProviders: ['google'],
  });
  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.ROOT}`, (route) =>
    route.fulfill({ json: profile }),
  );
  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.REAUTH_REQUEST}`, (route) =>
    route.fulfill({
      json: { message: 'Sent', operation: 'unlink_oauth', expiresAt: futureIso() },
    }),
  );
  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.REAUTH_CONFIRM}`, (route) =>
    route.fulfill({
      json: { message: 'Confirmed', operation: 'unlink_oauth', expiresAt: futureIso() },
    }),
  );
  await page.route(
    `**${API_BASE_PATH}${PROFILE_API_PATHS.signInMethodUnlink('google')}`,
    (route) => {
      profile = buildStubProfile(ROLE.CLIENT, { hasPassword: true, oauthProviders: [] });
      return route.fulfill({ json: profile });
    },
  );

  await page.goto(`${APP_ROUTES.PROFILE}?oauth_linked=google`);
  await expect(
    page.getByRole('heading', { name: SIGN_IN_METHODS_TEXTS.SECTION_TITLE }),
  ).toBeVisible();
  await expect(page.getByText(SIGN_IN_METHODS_TEXTS.LINKED_TOAST_TEXT('google'))).toBeVisible();
  await expect(page).toHaveURL(APP_ROUTES.PROFILE);

  await expect(page.getByText('Привязанный вход')).toHaveCount(0);
  await page.getByRole('button', { name: SIGN_IN_METHODS_TEXTS.DISCONNECT_BUTTON }).click();
  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByRole('heading', { name: SIGN_IN_METHODS_TEXTS.DISCONNECT_DIALOG_TITLE('google') }),
  ).toBeVisible();
  await expect(dialog.getByText(SIGN_IN_METHODS_TEXTS.OTP_SEND_INTRO(STUB_EMAIL))).toBeVisible();
  await expect(dialog.locator('input[type="password"]')).toHaveCount(0);
  await dialog.getByRole('button', { name: SIGN_IN_METHODS_TEXTS.OTP_SEND_BUTTON }).click();
  await expect(dialog.getByText(SIGN_IN_METHODS_TEXTS.OTP_SENT_INTRO(STUB_EMAIL))).toBeVisible();
  const introBox = await dialog
    .getByText(SIGN_IN_METHODS_TEXTS.OTP_SENT_INTRO(STUB_EMAIL))
    .boundingBox();
  const resendBox = await dialog.getByRole('button', { name: 'Отправить повторно' }).boundingBox();
  expect(
    Math.abs(
      (introBox?.x ?? 0) + (introBox?.width ?? 0) - ((resendBox?.x ?? 0) + (resendBox?.width ?? 0)),
    ),
  ).toBeLessThanOrEqual(2);
  await dialog.locator('input[inputmode="numeric"]').first().fill('123456');
  await dialog
    .getByRole('button', { name: SIGN_IN_METHODS_TEXTS.DISCONNECT_CONFIRM_BUTTON })
    .click();
  await expect(page.getByText(SIGN_IN_METHODS_TEXTS.UNLINKED_TOAST_TEXT('google'))).toBeVisible();
});

test('should protect last sign-in method on passwordless client and handle conflict toast', async ({
  page,
}) => {
  await openRoleCabinet(page, ROLE.CLIENT);
  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.ROOT}`, (route) =>
    route.fulfill({
      json: buildStubProfile(ROLE.CLIENT, { hasPassword: false, oauthProviders: ['google'] }),
    }),
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(
    `${APP_ROUTES.PROFILE}?oauth_link_error=${OAUTH_LINK_ERROR_CODES.PROVIDER_CONFLICT}`,
  );

  await expect(
    page.getByText(PROFILE_OAUTH_ERROR_MESSAGES[OAUTH_LINK_ERROR_CODES.PROVIDER_CONFLICT]),
  ).toBeVisible();
  await expect(page.getByText(SIGN_IN_METHODS_TEXTS.LAST_METHOD_NOTICE)).toBeVisible();
  await expect(
    page.getByRole('button', { name: SIGN_IN_METHODS_TEXTS.DISCONNECT_BUTTON }),
  ).toBeDisabled();
  await expect(
    page.getByRole('button', { name: SIGN_IN_METHODS_TEXTS.PASSWORD_CREATE }),
  ).toBeEnabled();

  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(hasOverflow).toBe(false);
});

test('should show verify-email notice for unverified client and hide section for courier', async ({
  page,
}) => {
  await openRoleCabinet(page, ROLE.CLIENT);
  await stubUnverifiedSession(page, ROLE.CLIENT);
  await page.goto(APP_ROUTES.PROFILE);
  await expect(page.getByText(SIGN_IN_METHODS_TEXTS.VERIFY_EMAIL_FIRST_NOTICE)).toBeVisible();

  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await openRoleCabinet(page, ROLE.COURIER);
  await page.goto(APP_ROUTES.COURIER_PROFILE);
  await expect(page.getByRole('heading', { name: 'Безопасность аккаунта' })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: SIGN_IN_METHODS_TEXTS.SECTION_TITLE }),
  ).toHaveCount(0);
});
