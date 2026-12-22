import { expect, test } from '@playwright/test';
import { ROLE } from '../../src/shared/session/auth-user';
import { openRoleCabinet, ROLE_CASES } from '../support/collapsible-sidebar';

const DESKTOP = { width: 1440, height: 900 };
const SHORT_DESKTOP = { width: 1440, height: 680 };

for (const cfg of ROLE_CASES) {
  test(`should refine expanded and collapsed desktop sidebar lower group and confirm logout for ${cfg.role}`, async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await openRoleCabinet(page, cfg.role);
    let logoutCalls = 0;
    await page.route('**/api/auth/logout', (route) => {
      logoutCalls += 1;
      return route.fulfill({ status: 204 });
    });

    await page.goto(cfg.startUrl);
    const sidebar = page.locator('aside');

    await expect(sidebar.getByRole('link', { name: 'Настройки', exact: true })).toBeVisible();
    await expect(sidebar.getByRole('link', { name: 'SwiftDrop, на главную' })).toBeVisible();
    const settingsLink = sidebar.getByRole('link', { name: 'Настройки', exact: true });
    const logoutBtn = sidebar.getByRole('button', { name: 'Выйти', exact: true });
    const profileLink = sidebar.getByRole('link', { name: 'Профиль: Анна Тестова' });
    await expect(settingsLink).toBeVisible();
    await expect(logoutBtn).toBeVisible();
    await expect(profileLink).toBeVisible();
    await expect(profileLink.locator('svg[aria-hidden="true"]')).toHaveCount(1);

    await sidebar.getByRole('button', { name: 'Свернуть меню' }).click();
    await expect(sidebar.getByRole('link', { name: 'SwiftDrop, на главную' })).toHaveCount(0);
    await expect(sidebar.getByRole('button', { name: 'Развернуть меню' })).toBeVisible();
    await expect(profileLink.locator('svg')).toHaveCount(0);

    await settingsLink.hover();
    await expect(page.getByRole('tooltip', { name: 'Настройки' })).toBeVisible();

    await logoutBtn.hover();
    await expect(page.getByRole('tooltip', { name: 'Выйти' })).toBeVisible();

    await page.setViewportSize(SHORT_DESKTOP);
    await expect(logoutBtn).toBeInViewport();
    await expect(sidebar.getByRole('link', { name: 'Профиль', exact: true })).toBeInViewport();

    await logoutBtn.click();
    const dialog = page.getByRole('dialog', { name: 'Выйти из аккаунта?' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Отмена' }).click();
    await expect(dialog).toBeHidden();
    expect(logoutCalls).toBe(0);
    await expect(logoutBtn).toBeFocused();

    await logoutBtn.click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Выйти', exact: true }).click();
    await expect(page).toHaveURL(/\/auth/);
    expect(logoutCalls).toBe(1);
  });
}

test('should avoid duplicate logout dialogs and block double submissions', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await openRoleCabinet(page, ROLE.CLIENT);
  let logoutCalls = 0;
  let resolveRequested!: () => void;
  const logoutRequested = new Promise<void>((resolve) => {
    resolveRequested = resolve;
  });
  let releaseLogout!: () => void;
  const logoutReleased = new Promise<void>((resolve) => {
    releaseLogout = resolve;
  });
  await page.route('**/api/auth/logout', async (route) => {
    logoutCalls += 1;
    resolveRequested();
    await logoutReleased;
    await route.fulfill({ status: 204 });
  });

  await page.goto('/profile');
  await page.locator('aside').getByRole('button', { name: 'Выйти', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Выйти из аккаунта?' })).toHaveCount(1);

  const dialog = page.getByRole('dialog', { name: 'Выйти из аккаунта?' });
  const confirmingButton = dialog.getByRole('button', { name: 'Выходим', exact: true });
  try {
    await dialog.getByRole('button', { name: 'Выйти', exact: true }).click();
    await expect(confirmingButton).toBeDisabled();
    await logoutRequested;
    expect(logoutCalls).toBe(1);
    await expect(confirmingButton).toBeDisabled();
  } finally {
    releaseLogout();
  }
  await expect(page).toHaveURL(/\/auth/);
  expect(logoutCalls).toBe(1);
});
