import { expect, type Page } from '@playwright/test';
import { AUTH_TEXTS } from '../../src/pages/auth/config/texts';
import { AUTH_API_PATHS } from '../../src/shared/api/endpoints/auth';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { paceStandLogin } from './admin/admin-pace';

export async function signInWithUi(page: Page, email: string, password: string): Promise<void> {
  await paceStandLogin();
  await page.goto(APP_ROUTES.AUTH);
  await page.getByLabel(AUTH_TEXTS.LABEL_EMAIL, { exact: true }).fill(email);
  await page.getByLabel(AUTH_TEXTS.LABEL_PASSWORD, { exact: true }).fill(password);
  await page.getByRole('button', { name: AUTH_TEXTS.SUBMIT_LOGIN, exact: true }).click();
}

export async function confirmSidebarLogout(page: Page): Promise<void> {
  await page.locator('aside').getByRole('button', { name: 'Выйти', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Выйти из аккаунта?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Выйти', exact: true }).click();
  await expect(page).toHaveURL(/\/auth/);
}

export async function waitForAuthMeStatus(page: Page, expectedStatus: number): Promise<void> {
  const response = await page.request.get(`${API_BASE_PATH}${AUTH_API_PATHS.ME}`);
  expect(response.status()).toBe(expectedStatus);
}

export async function trackAuthRequests(page: Page): Promise<{
  getLogoutCount: () => number;
  getRefreshCount: () => number;
  getMeCount: () => number;
}> {
  let logoutCount = 0;
  let refreshCount = 0;
  let meCount = 0;

  page.on('request', (req) => {
    const url = req.url();
    if (url.endsWith(`${API_BASE_PATH}${AUTH_API_PATHS.LOGOUT}`)) logoutCount += 1;
    if (url.endsWith(`${API_BASE_PATH}${AUTH_API_PATHS.REFRESH}`)) refreshCount += 1;
    if (url.endsWith(`${API_BASE_PATH}${AUTH_API_PATHS.ME}`)) meCount += 1;
  });

  return {
    getLogoutCount: () => logoutCount,
    getRefreshCount: () => refreshCount,
    getMeCount: () => meCount,
  };
}
