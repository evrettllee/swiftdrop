import { expect, type Page, test } from '@playwright/test';
import { PROFILE_API_PATHS } from '../../src/pages/profile/api/profile-api';
import { AVATAR_TEXTS } from '../../src/pages/profile/config/avatar';
import { SECURITY_TEXTS } from '../../src/pages/profile/config/security';
import { PROFILE_TEXTS } from '../../src/pages/profile/config/texts';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { registerClient } from '../support/client/client';

async function buildSamplePngBuffer(page: Page, width: number, height: number): Promise<Buffer> {
  const base64 = await page.evaluate(
    ([w, h]) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx !== null) {
        ctx.fillStyle = '#1e3a8a';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#16a34a';
        ctx.fillRect(Math.floor(w / 3), Math.floor(h / 4), Math.floor(w / 3), Math.floor(h / 2));
      }
      return canvas.toDataURL('image/png').split(',')[1] ?? '';
    },
    [width, height] as const,
  );
  return Buffer.from(base64, 'base64');
}

async function runAvatarFlowWhenStorageReady(page: Page): Promise<void> {
  await expect(page.getByRole('dialog', { name: AVATAR_TEXTS.CROP_TITLE })).toBeHidden();
  await page.getByRole('button', { name: AVATAR_TEXTS.VIEW_PHOTO }).click();
  const viewerDialog = page.getByRole('dialog', { name: AVATAR_TEXTS.CURRENT_ALT });
  const viewerImg = viewerDialog.getByRole('img', { name: AVATAR_TEXTS.VIEW_ALT });
  await expect(viewerImg).toBeVisible();
  const dims = await viewerImg.evaluate((el: HTMLImageElement) => ({
    w: el.naturalWidth,
    h: el.naturalHeight,
  }));
  expect(dims).toEqual({ w: 512, h: 512 });
  await viewerDialog.getByRole('button', { name: AVATAR_TEXTS.CLOSE_VIEW }).click();

  await page.reload();
  await expect(page.getByRole('button', { name: AVATAR_TEXTS.VIEW_PHOTO })).toBeVisible();
  await page.getByRole('button', { name: AVATAR_TEXTS.DELETE }).click();
  const deleteDialog = page.getByRole('dialog', { name: AVATAR_TEXTS.DELETE_DIALOG_TITLE });
  await deleteDialog
    .getByRole('button', { name: AVATAR_TEXTS.DELETE_CONFIRM, exact: true })
    .click();
  await expect(page.getByRole('button', { name: AVATAR_TEXTS.VIEW_PHOTO })).toHaveCount(0);
}

test('should complete real backend profile edit, crop upload request, password change, sessions revoke, and signout', async ({
  page,
}) => {
  const client = await registerClient(page.request);
  const samplePng = await buildSamplePngBuffer(page, 320, 200);

  await page.goto(APP_ROUTES.PROFILE);
  await expect(page.getByLabel(PROFILE_TEXTS.LABEL_FIRST_NAME)).toHaveValue(client.firstName);

  await page.getByLabel(PROFILE_TEXTS.LABEL_FIRST_NAME).fill('Ольга');
  await page.getByRole('button', { name: PROFILE_TEXTS.SAVE_CHANGES }).click();
  await expect(page.getByText(PROFILE_TEXTS.PERSONAL_SAVED_TITLE)).toBeVisible();

  await page.reload();
  await expect(page.getByLabel(PROFILE_TEXTS.LABEL_FIRST_NAME)).toHaveValue('Ольга');

  await page.getByRole('button', { name: AVATAR_TEXTS.BUTTON_ADD }).click();
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: 'portrait-crop.png', mimeType: 'image/png', buffer: samplePng });
  const cropDialog = page.getByRole('dialog', { name: AVATAR_TEXTS.CROP_TITLE });
  await cropDialog.getByRole('button', { name: AVATAR_TEXTS.ZOOM_IN }).click();

  const uploadResponsePromise = page.waitForResponse(
    (res) =>
      res.url().includes(`${API_BASE_PATH}${PROFILE_API_PATHS.AVATAR}`) &&
      res.request().method() === 'POST',
  );
  await cropDialog.getByRole('button', { name: AVATAR_TEXTS.SAVE }).click();
  const uploadResponse = await uploadResponsePromise;

  if (uploadResponse.status() === 200) {
    await runAvatarFlowWhenStorageReady(page);
  } else {
    expect(uploadResponse.status()).toBe(503);
    await expect(cropDialog.getByText('Сервис хранения файлов временно недоступен')).toBeVisible();
    await cropDialog.getByRole('button', { name: AVATAR_TEXTS.CANCEL }).click();
  }

  const nextPassword = 'Swift-New-Pass-2026!';
  await page.getByRole('button', { name: SECURITY_TEXTS.PASSWORD_CHANGE_BUTTON }).click();
  const pwdDialog = page.getByRole('dialog', { name: SECURITY_TEXTS.PASSWORD_CHANGE_DIALOG_TITLE });
  await pwdDialog.getByLabel(SECURITY_TEXTS.CURRENT_PASSWORD_LABEL).fill(client.password);
  await pwdDialog.getByLabel(SECURITY_TEXTS.NEW_PASSWORD_LABEL, { exact: true }).fill(nextPassword);
  await pwdDialog
    .getByLabel(SECURITY_TEXTS.CONFIRM_PASSWORD_LABEL, { exact: true })
    .fill(nextPassword);
  await pwdDialog.getByRole('button', { name: SECURITY_TEXTS.PASSWORD_SUBMIT_CHANGE }).click();
  await expect(page.getByText(SECURITY_TEXTS.PASSWORD_CHANGED_TOAST_TITLE)).toBeVisible();

  await page.reload();
  await expect(page.getByLabel(PROFILE_TEXTS.LABEL_FIRST_NAME)).toHaveValue('Ольга');

  await page.getByRole('button', { name: SECURITY_TEXTS.SESSIONS_END_BUTTON }).click();
  const sessionsDialog = page.getByRole('dialog', { name: SECURITY_TEXTS.SESSIONS_DIALOG_TITLE });
  await sessionsDialog.getByLabel(SECURITY_TEXTS.CURRENT_PASSWORD_LABEL).fill(nextPassword);
  await sessionsDialog
    .getByRole('button', { name: SECURITY_TEXTS.SESSIONS_CONFIRM_BUTTON })
    .click();
  await expect(page.getByText(SECURITY_TEXTS.SESSIONS_ENDED_TOAST_TITLE)).toBeVisible();

  await page.locator('aside').getByRole('button', { name: 'Выйти', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Выйти из аккаунта?' })
    .getByRole('button', { name: 'Выйти', exact: true })
    .click();
  await expect(page).toHaveURL(/\/auth/);
});
