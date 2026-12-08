import { expect, type Page, test } from '@playwright/test';
import { AUTH_TEXTS } from '../../src/pages/auth/config/texts';
import { SECURITY_TEXTS } from '../../src/pages/profile/config/security';
import { NOTIFICATIONS_API_PATHS } from '../../src/shared/api/endpoints/notification';
import {
  API_BASE_PATH,
  CSRF_HEADER_NAME,
  CSRF_HEADER_VALUE,
} from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { paceStandLogin } from '../support/admin/admin-pace';
import { registerClient, type TestClient } from '../support/client/client';

const NEXT_PASSWORD = 'Swift-Notif-Pass-2026!';

async function signOutViaSidebar(page: Page): Promise<void> {
  await page.locator('aside').getByRole('button', { name: 'Выйти', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Выйти из аккаунта?' });
  await dialog.getByRole('button', { name: 'Выйти', exact: true }).click();
  await expect(page).toHaveURL(/\/auth/);
}

async function signInWithPassword(page: Page, email: string, password: string): Promise<void> {
  await paceStandLogin();
  await page.goto(APP_ROUTES.AUTH);
  await page.getByLabel(AUTH_TEXTS.LABEL_EMAIL, { exact: true }).fill(email);
  await page.getByLabel(AUTH_TEXTS.LABEL_PASSWORD, { exact: true }).fill(password);
  await page.getByRole('button', { name: AUTH_TEXTS.SUBMIT_LOGIN, exact: true }).click();
  await expect(page).toHaveURL(APP_ROUTES.ORDERS);
}

async function submitPasswordChange(page: Page, currentPassword: string): Promise<void> {
  await page.goto(APP_ROUTES.PROFILE);
  await page.getByRole('button', { name: SECURITY_TEXTS.PASSWORD_CHANGE_BUTTON }).click();
  const pwdDialog = page.getByRole('dialog', {
    name: SECURITY_TEXTS.PASSWORD_CHANGE_DIALOG_TITLE,
  });
  await pwdDialog.getByLabel(SECURITY_TEXTS.CURRENT_PASSWORD_LABEL).fill(currentPassword);
  await pwdDialog
    .getByLabel(SECURITY_TEXTS.NEW_PASSWORD_LABEL, { exact: true })
    .fill(NEXT_PASSWORD);
  await pwdDialog
    .getByLabel(SECURITY_TEXTS.CONFIRM_PASSWORD_LABEL, { exact: true })
    .fill(NEXT_PASSWORD);
  await pwdDialog.getByRole('button', { name: SECURITY_TEXTS.PASSWORD_SUBMIT_CHANGE }).click();
  await expect(page.getByText(SECURITY_TEXTS.PASSWORD_CHANGED_TOAST_TITLE)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Уведомления: 1', exact: true })).toBeVisible();
}

async function changePasswordAndRevokeSessions(page: Page, currentPassword: string): Promise<void> {
  await submitPasswordChange(page, currentPassword);

  await page.getByRole('button', { name: SECURITY_TEXTS.SESSIONS_END_BUTTON }).click();
  const sessionsDialog = page.getByRole('dialog', {
    name: SECURITY_TEXTS.SESSIONS_DIALOG_TITLE,
  });
  await sessionsDialog.getByLabel(SECURITY_TEXTS.CURRENT_PASSWORD_LABEL).fill(NEXT_PASSWORD);
  await sessionsDialog
    .getByRole('button', { name: SECURITY_TEXTS.SESSIONS_CONFIRM_BUTTON })
    .click();
  await expect(page.getByText(SECURITY_TEXTS.SESSIONS_ENDED_TOAST_TITLE)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Уведомления: 2', exact: true })).toBeVisible();
}

test('should persist real backend notifications, read state, filtering, search and sorting across reloads', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const client: TestClient = await registerClient(page.request);

  await changePasswordAndRevokeSessions(page, client.password);

  await page.goto(APP_ROUTES.NOTIFICATIONS);
  await expect(page.getByText('Пароль изменён', { exact: true })).toBeVisible();
  await expect(page.getByText('Сеансы завершены', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: /Пароль изменён/ }).click();
  await expect(page).toHaveURL(APP_ROUTES.PROFILE);
  await page.goto(APP_ROUTES.NOTIFICATIONS);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Уведомления: 1', exact: true })).toBeVisible();
  await expect(page.locator('main section h2').first()).toHaveText('Сегодня');

  await page.getByLabel('Статус', { exact: true }).selectOption('unread');
  await expect(page.locator('main button[data-unread]')).toHaveCount(1);
  await expect(page.getByText('Сеансы завершены', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Сбросить фильтры' }).click();
  await page.getByLabel('Поиск уведомлений').fill('Пароль');
  await expect(page.locator('main button[data-unread]')).toHaveCount(1);
  await expect(page.getByText('Пароль изменён', { exact: true })).toBeVisible();

  await page.getByLabel('Очистить поиск').click();
  await page.getByLabel('Сортировка', { exact: true }).selectOption('createdAt:asc');
  await expect(page.locator('main button[data-unread]').first()).toContainText('Пароль изменён');

  await page.getByRole('button', { name: 'Выбрать', exact: true }).click();
  await page.getByRole('button', { name: /Сеансы завершены/ }).click();
  await page.getByRole('button', { name: 'Прочитать выбранные', exact: true }).click();
  await expect(page.getByText('Все прочитаны')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Все прочитаны')).toBeVisible();
});

test('should isolate real backend notifications between users and restore them after signing in again', async ({
  page,
  browser,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const firstClient: TestClient = await registerClient(page.request);

  await submitPasswordChange(page, firstClient.password);

  const listResponse = await page.request.get(`${API_BASE_PATH}${NOTIFICATIONS_API_PATHS.ROOT}`);
  expect(listResponse.ok()).toBe(true);
  const listJson = (await listResponse.json()) as {
    items: Array<{ notificationId: number }>;
  };
  const firstNotificationId = listJson.items[0].notificationId;

  const baseURL = new URL(page.url()).origin;
  const secondContext = await browser.newContext({ baseURL });

  try {
    const secondPage = await secondContext.newPage();
    await registerClient(secondPage.request);
    await secondPage.goto(APP_ROUTES.NOTIFICATIONS);
    await expect(secondPage.getByText('Пока нет уведомлений')).toBeVisible();

    const forbiddenResponse = await secondPage.request.patch(
      `${API_BASE_PATH}${NOTIFICATIONS_API_PATHS.markRead(firstNotificationId)}`,
      { headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE } },
    );
    expect(forbiddenResponse.status()).toBe(404);
  } finally {
    await secondContext.close();
  }

  await signOutViaSidebar(page);
  await signInWithPassword(page, firstClient.email, NEXT_PASSWORD);
  await page.goto(APP_ROUTES.NOTIFICATIONS);
  await expect(page.getByText('Пароль изменён', { exact: true })).toBeVisible();
});
