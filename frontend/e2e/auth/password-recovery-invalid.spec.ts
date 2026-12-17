import { expect, test } from '@playwright/test';
import { SET_PASSWORD_TEXTS } from '../../src/pages/set-password/config/texts';
import { AUTH_API_PATHS } from '../../src/shared/api/endpoints/auth';
import { API_BASE_PATH, HTTP_STATUS } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { PASSWORD_LINK_KIND } from '../../src/shared/session/password-link';
import { expectNeutralInvalidLink } from '../support/password-recovery';
import { fillPasswords, openSetPassword, STAND_PASSWORD } from '../support/set-password';

const RECOVERY_TOKEN = 'R'.repeat(43);

test('should show neutral invalid link wording for missing and malformed links and open forgot-password', async ({
  page,
}) => {
  await page.goto('/set-password');
  await expectNeutralInvalidLink(page);

  await openSetPassword(page, 'not-a-valid-token');
  await expectNeutralInvalidLink(page);

  await page.getByRole('link', { name: SET_PASSWORD_TEXTS.REQUEST_NEW_LINK }).click();
  await expect(page).toHaveURL(APP_ROUTES.FORGOT_PASSWORD);
});

test('should keep recovery-specific invalid wording when link expires before submit', async ({
  page,
}) => {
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
        status: HTTP_STATUS.NOT_FOUND,
        json: { message: SET_PASSWORD_TEXTS.INVALID_TITLE },
      });
    },
  );

  await page.goto(`/set-password/${RECOVERY_TOKEN}`);
  await fillPasswords(page, STAND_PASSWORD);
  await page.getByRole('button', { name: SET_PASSWORD_TEXTS.RECOVERY_SUBMIT }).click();

  await expect(
    page.getByRole('heading', { level: 1, name: SET_PASSWORD_TEXTS.INVALID_TITLE }),
  ).toBeVisible();
  await expect(page.getByText(SET_PASSWORD_TEXTS.INVALID_RECOVERY_TEXT)).toBeVisible();
});
