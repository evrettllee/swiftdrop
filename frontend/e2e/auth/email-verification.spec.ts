import { expect, type Page, test } from '@playwright/test';
import { PROFILE_API_PATHS } from '../../src/pages/profile/api/profile-api';
import { AUTH_TEXTS } from '../../src/pages/auth/config/texts';
import { EMAIL_VERIFICATION_TEXTS } from '../../src/pages/profile/config/verification';
import { AUTH_API_PATHS } from '../../src/shared/api/endpoints/auth';
import { API_BASE_PATH, HTTP_STATUS } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE, type Role } from '../../src/shared/session/auth-user';
import { openRoleCabinet, ROLE_CASES } from '../support/collapsible-sidebar';
import { buildStubProfile, stubUnverifiedSession } from '../support/stub-session';

const PHONE = { width: 375, height: 812 };

async function stubUnverifiedUser(page: Page, role: Role): Promise<void> {
  await openRoleCabinet(page, role);
  await stubUnverifiedSession(page, role);
}

for (const cfg of ROLE_CASES) {
  test(`should show verification banner for unverified ${cfg.role}`, async ({ page }) => {
    await stubUnverifiedUser(page, cfg.role);
    await page.goto(cfg.profileUrl);

    await expect(
      page.getByText(EMAIL_VERIFICATION_TEXTS.STATUS_UNVERIFIED, { exact: true }),
    ).toBeVisible();
    await expect(page.getByText(EMAIL_VERIFICATION_TEXTS.BANNER_TITLE)).toBeVisible();
  });
}

test('should handle OTP errors, clipboard paste, lockout and confirmation success', async ({
  page,
}) => {
  await stubUnverifiedUser(page, ROLE.CLIENT);
  await page.setViewportSize(PHONE);

  let confirmAttempt = 0;
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.EMAIL_VERIFICATION_CONFIRM}`, (route) => {
    confirmAttempt += 1;
    if (confirmAttempt === 1) {
      return route.fulfill({
        status: HTTP_STATUS.UNPROCESSABLE_CONTENT,
        json: { message: 'Неверный код. Осталось попыток: 4' },
      });
    }
    if (confirmAttempt === 2) {
      return route.fulfill({
        status: HTTP_STATUS.TOO_MANY_REQUESTS,
        json: { message: 'Превышено количество попыток. Запросите новый код' },
      });
    }
    return route.fulfill({ json: { message: 'Email подтверждён', emailVerified: true } });
  });

  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.EMAIL_VERIFICATION_RESEND}`, (route) =>
    route.fulfill({ json: { message: 'Код подтверждения отправлен на email' } }),
  );

  await page.goto(APP_ROUTES.PROFILE);
  await page.getByRole('button', { name: EMAIL_VERIFICATION_TEXTS.ACTION_ENTER_CODE }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const submitButton = dialog.getByRole('button', { name: EMAIL_VERIFICATION_TEXTS.SUBMIT });
  await expect(submitButton).toBeDisabled();

  const otpInput = dialog.getByLabel(EMAIL_VERIFICATION_TEXTS.CODE_LABEL);
  await otpInput.fill('11111');
  await expect(submitButton).toBeDisabled();

  await otpInput.fill('111111');
  await submitButton.click();
  await expect(dialog.getByText('Неверный код. Осталось попыток: 4')).toBeVisible();
  await expect(otpInput).toHaveAttribute('aria-invalid', 'true');

  await otpInput.fill('222222');
  await submitButton.click();
  await expect(dialog.getByText(EMAIL_VERIFICATION_TEXTS.LOCKED_WARNING_TITLE)).toBeVisible();
  await expect(submitButton).toBeDisabled();

  await dialog.getByRole('button', { name: EMAIL_VERIFICATION_TEXTS.DIALOG_RESEND }).click();
  await expect(
    dialog.getByRole('button', { name: EMAIL_VERIFICATION_TEXTS.DIALOG_RESEND }),
  ).toBeDisabled();
  await expect(dialog.getByText(/Повторная отправка через 0:/)).toBeVisible();

  await otpInput.evaluate((element) => {
    const data = new DataTransfer();
    data.setData('text/plain', '12-34 56');
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }));
  });
  await expect(otpInput).toHaveValue('123456');
  await submitButton.click();

  await expect(dialog).toBeHidden();
  await expect(
    page.getByText(EMAIL_VERIFICATION_TEXTS.STATUS_VERIFIED, { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(EMAIL_VERIFICATION_TEXTS.BANNER_TITLE)).toBeHidden();
});

test('should start initial resend cooldown after registration and sync 409 already verified', async ({
  page,
}) => {
  await openRoleCabinet(page, ROLE.CLIENT);
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.ME}`, (route) =>
    route.fulfill({ status: HTTP_STATUS.UNAUTHORIZED, json: { message: 'Unauthorized' } }),
  );
  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.ROOT}`, (route) =>
    route.fulfill({
      json: buildStubProfile(ROLE.CLIENT, {
        userId: 501,
        firstName: 'Иван',
        lastName: 'Петров',
        email: 'new-client@example.com',
        phone: '+375291234567',
        emailVerified: false,
      }),
    }),
  );
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.REGISTER}`, (route) =>
    route.fulfill({
      json: {
        user: {
          userId: 501,
          firstName: 'Иван',
          lastName: 'Петров',
          email: 'new-client@example.com',
          phone: '+375291234567',
          role: ROLE.CLIENT,
          emailVerified: false,
          avatarUrl: null,
        },
      },
    }),
  );
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.EMAIL_VERIFICATION_CONFIRM}`, (route) =>
    route.fulfill({ status: HTTP_STATUS.CONFLICT, json: { message: 'Email уже подтверждён' } }),
  );

  await page.goto(APP_ROUTES.AUTH);
  await page.getByRole('tab', { name: AUTH_TEXTS.TAB_REGISTER }).click();
  await page.getByLabel(AUTH_TEXTS.LABEL_FIRST_NAME).fill('Иван');
  await page.getByLabel(AUTH_TEXTS.LABEL_LAST_NAME).fill('Петров');
  await page.getByLabel(AUTH_TEXTS.LABEL_EMAIL).fill('new-client@example.com');
  await page.getByLabel(AUTH_TEXTS.LABEL_PHONE).fill('+375291234567');
  await page.getByLabel(AUTH_TEXTS.LABEL_PASSWORD, { exact: true }).fill('Strong-Pass-2026!');
  await page.getByLabel(AUTH_TEXTS.LABEL_CONFIRM_PASSWORD, { exact: true }).fill('Strong-Pass-2026!');
  await page.getByRole('checkbox').check({ force: true });
  await page.getByRole('button', { name: AUTH_TEXTS.SUBMIT_REGISTER }).click();

  await expect(page).toHaveURL(APP_ROUTES.ORDERS);
  await page.getByRole('link', { name: /Профиль/ }).first().click();
  await expect(page).toHaveURL(APP_ROUTES.PROFILE);
  await expect(page.getByRole('button', { name: /Повторная отправка через 0:/ })).toBeDisabled();

  await page.getByRole('button', { name: EMAIL_VERIFICATION_TEXTS.ACTION_ENTER_CODE }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(EMAIL_VERIFICATION_TEXTS.CODE_LABEL).fill('123456');
  await dialog.getByRole('button', { name: EMAIL_VERIFICATION_TEXTS.SUBMIT }).click();
  await expect(
    page.getByText(EMAIL_VERIFICATION_TEXTS.STATUS_VERIFIED, { exact: true }),
  ).toBeVisible();
});
