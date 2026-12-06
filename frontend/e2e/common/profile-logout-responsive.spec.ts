import { expect, test } from '@playwright/test';
import { PROFILE_TEXTS } from '../../src/pages/profile/config/texts';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { AUTH_API_PATHS } from '../../src/shared/api/endpoints/auth';
import { type Role, ROLE } from '../../src/shared/session/auth-user';
import { expectNoOverflow, openRoleCabinet } from '../support/collapsible-sidebar';

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 375, height: 844 };

const PROFILE_BY_ROLE: { role: Role; path: string }[] = [
  { role: ROLE.CLIENT, path: '/profile' },
  { role: ROLE.COURIER, path: '/courier/profile' },
  { role: ROLE.MANAGER, path: '/manager/profile' },
  { role: ROLE.ADMIN, path: '/admin/profile' },
];

for (const cfg of PROFILE_BY_ROLE) {
  test(`should hide duplicate logout on desktop profile and render full-width mobile logout for ${cfg.role}`, async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await openRoleCabinet(page, cfg.role);
    await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.LOGOUT}`, (route) =>
      route.fulfill({ status: 204 }),
    );
    await page.goto(cfg.path);

    const profileLogout = page.getByRole('button', { name: PROFILE_TEXTS.SIGN_OUT });
    await expect(profileLogout).toBeHidden();
    await expect(page.locator('aside').getByRole('button', { name: 'Выйти', exact: true })).toBeVisible();
    await expectNoOverflow(page, DESKTOP.width);

    await page.setViewportSize(MOBILE);
    await expect(profileLogout).toBeVisible();
    await expectNoOverflow(page, MOBILE.width);

    await profileLogout.scrollIntoViewIfNeeded();
    const btnBox = await profileLogout.boundingBox();
    const navBox = await page.locator('[data-bottom-nav]').boundingBox();
    expect(btnBox?.width ?? 0).toBeGreaterThan(280);
    if (btnBox !== null && navBox !== null) {
      expect(btnBox.y + btnBox.height).toBeLessThanOrEqual(navBox.y);
    }

    await profileLogout.click();
    const dialog = page.getByRole('dialog', { name: 'Выйти из аккаунта?' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Выйти', exact: true }).click();
    await expect(page).toHaveURL(/\/auth/);
  });
}
