import { expect, test } from '@playwright/test';
import { AUTH_TEXTS } from '../../src/pages/auth/config/texts';
import { AUTH_API_PATHS } from '../../src/shared/api/endpoints/auth';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { paceStandLogin } from '../support/admin/admin-pace';
import { registerClient } from '../support/client/client';

test('should keep independent browser context signed in when another session logs out', async ({
  browser,
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const client = await registerClient(page.request);
  await page.goto(APP_ROUTES.ORDERS);
  await expect(page).toHaveURL(APP_ROUTES.ORDERS);

  const baseURL = new URL(page.url()).origin;
  const secondContext = await browser.newContext({ baseURL });

  try {
    const secondPage = await secondContext.newPage();
    await secondPage.setViewportSize({ width: 1440, height: 900 });
    await paceStandLogin();
    await secondPage.goto(APP_ROUTES.AUTH);
    await secondPage.getByLabel(AUTH_TEXTS.LABEL_EMAIL, { exact: true }).fill(client.email);
    await secondPage.getByLabel(AUTH_TEXTS.LABEL_PASSWORD, { exact: true }).fill(client.password);
    await secondPage.getByRole('button', { name: AUTH_TEXTS.SUBMIT_LOGIN, exact: true }).click();
    await expect(secondPage).toHaveURL(APP_ROUTES.ORDERS);

    await page.locator('aside').getByRole('button', { name: 'Выйти', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Выйти из аккаунта?' });
    await dialog.getByRole('button', { name: 'Выйти', exact: true }).click();
    await expect(page).toHaveURL(/\/auth/);

    const secondMe = await secondPage.request.get(`${API_BASE_PATH}${AUTH_API_PATHS.ME}`);
    expect(secondMe.ok()).toBe(true);
    await secondPage.reload();
    await expect(secondPage).toHaveURL(APP_ROUTES.ORDERS);
  } finally {
    await secondContext.close();
  }
});
