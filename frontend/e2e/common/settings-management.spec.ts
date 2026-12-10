import { expect, test } from '@playwright/test';
import { SETTINGS_PAGE_TEXTS } from '../../src/pages/settings/config/texts';
import { USER_SETTINGS_API_PATHS } from '../../src/entities/user-setting';
import { API_BASE_PATH, HTTP_METHOD, HTTP_STATUS } from '../../src/shared/api/request-config';
import { ROLE } from '../../src/shared/session/auth-user';
import { expectNoOverflow, openRoleCabinet, ROLE_CASES } from '../support/collapsible-sidebar';
import {
  ALL_CATEGORY_LABELS,
  EXPECTED_ROLE_LABELS,
  profilePathForRole,
  settingsPathForRole,
  stubRoleSettings,
} from '../support/settings';

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 375, height: 844 };

for (const cfg of ROLE_CASES) {
  test(`should navigate desktop & mobile Settings, relocate theme, and render role categories for ${cfg.role}`, async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await openRoleCabinet(page, cfg.role);
    await stubRoleSettings(page, cfg.role);
    await page.goto(cfg.startUrl);

    const sidebar = page.locator('aside');
    const settingsLink = sidebar.getByRole('link', { name: 'Настройки', exact: true });
    await settingsLink.click();
    await expect(page).toHaveURL(settingsPathForRole(cfg.role));
    await expect(page.getByRole('heading', { level: 1, name: 'Настройки' })).toBeVisible();

    await expect(
      page.getByRole('radiogroup', { name: SETTINGS_PAGE_TEXTS.THEME_GROUP_LABEL }),
    ).toBeVisible();
    await page.getByText(SETTINGS_PAGE_TEXTS.THEME_DARK, { exact: true }).click();
    await expect(page.getByRole('radio', { name: SETTINGS_PAGE_TEXTS.THEME_DARK })).toBeChecked();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('radio', { name: SETTINGS_PAGE_TEXTS.THEME_DARK })).toBeChecked();

    for (const label of ALL_CATEGORY_LABELS) {
      const expectedVisible = EXPECTED_ROLE_LABELS[cfg.role].includes(label);
      await expect(page.getByRole('switch', { name: label, exact: true })).toHaveCount(
        expectedVisible ? 1 : 0,
      );
    }
    const securitySwitch = page.getByRole('switch', {
      name: SETTINGS_PAGE_TEXTS.SECURITY_TITLE,
      exact: true,
    });
    await expect(securitySwitch).toBeChecked();
    await expect(securitySwitch).toBeDisabled();
    await expect(page.getByRole('switch', { name: /Все уведомления/i })).toHaveCount(0);
    await expectNoOverflow(page, DESKTOP.width);

    await page.goto(profilePathForRole(cfg.role));
    await expect(page.getByText('Тема оформления')).toHaveCount(0);
    await expect(page.locator('main').getByRole('link', { name: 'Настройки' })).toBeHidden();

    await page.setViewportSize(MOBILE);
    const mobileSettingsTab = page
      .locator('main')
      .getByRole('link', { name: 'Настройки', exact: true });
    await expect(mobileSettingsTab).toBeVisible();
    await mobileSettingsTab.click();
    await expect(page).toHaveURL(settingsPathForRole(cfg.role));
    await expectNoOverflow(page, MOBILE.width);

    await page.setViewportSize(DESKTOP);
    await sidebar.getByRole('button', { name: 'Свернуть меню' }).click();
    await settingsLink.hover();
    await expect(page.getByRole('tooltip', { name: 'Настройки' })).toBeVisible();
    await settingsLink.click();
    await expect(page).toHaveURL(settingsPathForRole(cfg.role));
  });
}

test('should persist support and sound switches independently, handle failures, and recover load errors', async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  await openRoleCabinet(page, ROLE.CLIENT);
  let failLoad = true;
  const controller = await stubRoleSettings(page, ROLE.CLIENT);
  await page.route(`**${API_BASE_PATH}${USER_SETTINGS_API_PATHS.ROOT}`, async (route) => {
    if (failLoad && route.request().method() === HTTP_METHOD.GET) {
      await route.fulfill({
        status: HTTP_STATUS.SERVICE_UNAVAILABLE,
        json: { message: 'Ошибка сервера' },
      });
      return;
    }
    await route.fallback();
  });

  await page.goto(settingsPathForRole(ROLE.CLIENT));
  await expect(page.getByText(SETTINGS_PAGE_TEXTS.NOTIFICATIONS_LOAD_ERROR)).toBeVisible();
  failLoad = false;
  await page.getByRole('button', { name: 'Повторить' }).click();

  await expect(page.getByRole('switch', { name: 'Сообщения в чате', exact: true })).toHaveCount(0);
  const supportSwitch = page.getByRole('switch', { name: 'Поддержка', exact: true });
  const soundSwitch = page.getByRole('switch', {
    name: SETTINGS_PAGE_TEXTS.SOUND_TITLE,
    exact: true,
  });
  await expect(supportSwitch).toBeChecked();
  await expect(soundSwitch).toBeChecked();

  await supportSwitch.click();
  await expect(supportSwitch).not.toBeChecked();
  await soundSwitch.click();
  await expect(soundSwitch).not.toBeChecked();
  await page.reload();
  await expect(supportSwitch).not.toBeChecked();
  await expect(soundSwitch).not.toBeChecked();

  controller.failNextPatch = true;
  await supportSwitch.click();
  await expect(page.getByText(SETTINGS_PAGE_TEXTS.NOTIFICATIONS_SAVE_ERROR).first()).toBeVisible();
  await expect(supportSwitch).not.toBeChecked();
  expect(controller.state.notifications.support).toBe(false);
});
