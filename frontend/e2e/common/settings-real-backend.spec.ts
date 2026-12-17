import { expect, type Page, test } from '@playwright/test';
import { AUTH_TEXTS } from '../../src/pages/auth/config/texts';
import { SETTINGS_PAGE_TEXTS } from '../../src/pages/settings/config/texts';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { paceStandLogin } from '../support/admin/admin-pace';
import { registerClient, type TestClient } from '../support/client/client';

async function signOutViaSidebar(page: Page): Promise<void> {
  await page.locator('aside').getByRole('button', { name: 'Выйти', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Выйти из аккаунта?' });
  await dialog.getByRole('button', { name: 'Выйти', exact: true }).click();
  await expect(page).toHaveURL(/\/auth/);
}

async function signInViaForm(page: Page, user: TestClient): Promise<void> {
  await paceStandLogin();
  await page.goto(APP_ROUTES.AUTH);
  await page.getByLabel(AUTH_TEXTS.LABEL_EMAIL, { exact: true }).fill(user.email);
  await page.getByLabel(AUTH_TEXTS.LABEL_PASSWORD, { exact: true }).fill(user.password);
  await page.getByRole('button', { name: AUTH_TEXTS.SUBMIT_LOGIN, exact: true }).click();
  await expect(page).toHaveURL(APP_ROUTES.ORDERS);
}

test('should persist client preferences in backend DB across reload, sign-out/sign-in, and isolate users', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const firstClient = await registerClient(page.request);

  await page.goto(APP_ROUTES.SETTINGS);
  await expect(page.getByRole('switch', { name: 'Сообщения в чате', exact: true })).toHaveCount(0);
  const supportSwitch = page.getByRole('switch', { name: 'Поддержка', exact: true });
  const paymentsSwitch = page.getByRole('switch', { name: 'Оплата и возвраты', exact: true });
  const soundSwitch = page.getByRole('switch', {
    name: SETTINGS_PAGE_TEXTS.SOUND_TITLE,
    exact: true,
  });
  const securitySwitch = page.getByRole('switch', {
    name: SETTINGS_PAGE_TEXTS.SECURITY_TITLE,
    exact: true,
  });

  await expect(supportSwitch).toBeChecked();
  await expect(paymentsSwitch).toBeChecked();
  await expect(soundSwitch).toBeChecked();
  await expect(securitySwitch).toBeChecked();
  await expect(securitySwitch).toBeDisabled();

  await supportSwitch.click();
  await expect(supportSwitch).not.toBeChecked();
  await soundSwitch.click();
  await expect(soundSwitch).not.toBeChecked();

  await page.reload();
  await expect(supportSwitch).not.toBeChecked();
  await expect(paymentsSwitch).toBeChecked();
  await expect(soundSwitch).not.toBeChecked();
  await expect(securitySwitch).toBeChecked();

  await signOutViaSidebar(page);
  const secondClient = await registerClient(page.request);
  await page.goto(APP_ROUTES.SETTINGS);
  await expect(supportSwitch).toBeChecked();
  await expect(soundSwitch).toBeChecked();

  await signOutViaSidebar(page);
  await signInViaForm(page, firstClient);
  await page.goto(APP_ROUTES.SETTINGS);
  await expect(supportSwitch).not.toBeChecked();
  await expect(soundSwitch).not.toBeChecked();
  await expect(paymentsSwitch).toBeChecked();
  expect(secondClient.email).not.toBe(firstClient.email);
});
