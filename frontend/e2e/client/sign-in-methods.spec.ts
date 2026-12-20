import { expect, type Page, test } from '@playwright/test';
import {
  PROFILE_OAUTH_ERROR_MESSAGES,
  SIGN_IN_METHODS_TEXTS,
} from '../../src/pages/profile/config/sign-in-methods';
import { API_BASE_PATH, AUTH_API_PATHS, OAUTH_LINK_ERROR_CODES } from '../../src/shared/api';
import { APP_ROUTES } from '../../src/shared/routes';
import { ROLE } from '../../src/shared/session';

function makeProfile(overrides: Record<string, unknown> = {}) {
  return {
    userId: 55,
    firstName: 'Елена',
    lastName: 'Соколова',
    email: 'elena@example.com',
    phone: null,
    role: ROLE.CLIENT,
    avatarUrl: null,
    emailVerified: true,
    hasPassword: true,
    oauthProviders: [],
    pendingEmailChange: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    lastLoginAt: '2026-12-18T10:00:00.000Z',
    ...overrides,
  };
}

async function stubProfileSession(page: Page, profile: ReturnType<typeof makeProfile>) {
  const { userId, firstName, lastName, email, phone, role, emailVerified, avatarUrl } = profile;
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.ME}`, (route) =>
    route.fulfill({
      json: { userId, firstName, lastName, email, phone, role, emailVerified, avatarUrl },
    }),
  );
  await page.route(`**${API_BASE_PATH}/profile`, (route) => route.fulfill({ json: profile }));
  await page.route(`**${API_BASE_PATH}/notifications/unread-count`, (route) =>
    route.fulfill({ json: { count: 0 } }),
  );
  await page.route(`**${API_BASE_PATH}/users/me/settings`, (route) =>
    route.fulfill({ json: { theme: 'light', soundEnabled: true } }),
  );
  await page.route(`**${API_BASE_PATH}/orders**`, (route) =>
    route.fulfill({ json: { items: [], total: 0 } }),
  );
  await page.route(`**${API_BASE_PATH}/couriers/me`, (route) =>
    route.fulfill({ status: 404, json: { message: 'Not found' } }),
  );
  await page.route(`**${API_BASE_PATH}/socket.io/**`, (route) => route.abort());
}

test('should disconnect OAuth provider via OTP even when client has a password', async ({
  page,
}) => {
  let profile = makeProfile({ hasPassword: true, oauthProviders: ['google'] });
  await stubProfileSession(page, profile);
  await page.route(`**${API_BASE_PATH}/profile/reauth/request`, (route) =>
    route.fulfill({
      json: {
        message: 'Sent',
        operation: 'unlink_oauth',
        expiresAt: '2026-12-18T12:10:00.000Z',
      },
    }),
  );
  await page.route(`**${API_BASE_PATH}/profile/reauth/confirm`, (route) =>
    route.fulfill({
      json: {
        message: 'Confirmed',
        operation: 'unlink_oauth',
        expiresAt: '2026-12-18T12:10:00.000Z',
      },
    }),
  );
  await page.route(`**${API_BASE_PATH}/profile/sign-in-methods/oauth/google`, (route) => {
    profile = makeProfile({ hasPassword: true, oauthProviders: [] });
    return route.fulfill({ json: profile });
  });

  await page.goto(`${APP_ROUTES.PROFILE}?oauth_linked=google`);
  await expect(
    page.getByRole('heading', { name: SIGN_IN_METHODS_TEXTS.SECTION_TITLE }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(SIGN_IN_METHODS_TEXTS.LINKED_TOAST_TEXT('google'))).toBeVisible();
  await expect(page).toHaveURL(APP_ROUTES.PROFILE);

  await expect(page.getByText('Привязанный вход')).toHaveCount(0);
  await page.getByRole('button', { name: SIGN_IN_METHODS_TEXTS.DISCONNECT_BUTTON }).click();
  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByRole('heading', { name: SIGN_IN_METHODS_TEXTS.DISCONNECT_DIALOG_TITLE('google') }),
  ).toBeVisible();
  await expect(
    dialog.getByText(SIGN_IN_METHODS_TEXTS.OTP_SEND_INTRO('elena@example.com')),
  ).toBeVisible();
  await expect(dialog.locator('input[type="password"]')).toHaveCount(0);
  await dialog.getByRole('button', { name: SIGN_IN_METHODS_TEXTS.OTP_SEND_BUTTON }).click();
  await expect(
    dialog.getByText(SIGN_IN_METHODS_TEXTS.OTP_SENT_INTRO('elena@example.com')),
  ).toBeVisible();
  await dialog.locator('input[inputmode="numeric"]').first().fill('123456');
  await dialog
    .getByRole('button', { name: SIGN_IN_METHODS_TEXTS.DISCONNECT_CONFIRM_BUTTON })
    .click();
  await expect(page.getByText(SIGN_IN_METHODS_TEXTS.UNLINKED_TOAST_TEXT('google'))).toBeVisible();
});

test('should protect last sign-in method on passwordless client and handle conflict toast', async ({
  page,
}) => {
  const profile = makeProfile({ hasPassword: false, oauthProviders: ['google'] });
  await stubProfileSession(page, profile);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(
    `${APP_ROUTES.PROFILE}?oauth_link_error=${OAUTH_LINK_ERROR_CODES.PROVIDER_CONFLICT}`,
  );

  await expect(
    page.getByText(PROFILE_OAUTH_ERROR_MESSAGES[OAUTH_LINK_ERROR_CODES.PROVIDER_CONFLICT]),
  ).toBeVisible({ timeout: 15_000 });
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
  const unverified = makeProfile({ emailVerified: false, hasPassword: true, oauthProviders: [] });
  await stubProfileSession(page, unverified);
  await page.goto(APP_ROUTES.PROFILE);
  await expect(page.getByText(SIGN_IN_METHODS_TEXTS.VERIFY_EMAIL_FIRST_NOTICE)).toBeVisible({
    timeout: 15_000,
  });

  const courier = makeProfile({ role: ROLE.COURIER, hasPassword: true, oauthProviders: [] });
  await page.unroute(`**${API_BASE_PATH}${AUTH_API_PATHS.ME}`);
  await page.unroute(`**${API_BASE_PATH}/profile`);
  await stubProfileSession(page, courier);
  await page.goto(APP_ROUTES.COURIER_PROFILE);
  await expect(page.getByRole('heading', { name: 'Безопасность аккаунта' })).toBeVisible({
    timeout: 15_000,
  });
  await expect(
    page.getByRole('heading', { name: SIGN_IN_METHODS_TEXTS.SECTION_TITLE }),
  ).toHaveCount(0);
});
