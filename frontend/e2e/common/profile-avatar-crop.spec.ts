import { expect, type Page, test } from '@playwright/test';
import { PROFILE_API_PATHS } from '../../src/pages/profile/api/profile-api';
import { AVATAR_TEXTS } from '../../src/pages/profile/config/avatar';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { openRoleCabinet } from '../support/collapsible-sidebar';
import { buildStubProfile } from '../support/stub-session';

async function makeWideTestPng(page: Page, width: number, height: number): Promise<Buffer> {
  const base64 = await page.evaluate(
    ([w, h]) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx !== null) {
        ctx.fillStyle = '#fcfcfd';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#1e3a8a';
        ctx.fillRect(0, 0, Math.floor(w / 2), h);
      }
      return canvas.toDataURL('image/png').split(',')[1] ?? '';
    },
    [width, height] as const,
  );
  return Buffer.from(base64, 'base64');
}

function makeFakeHeicBuffer(): Buffer {
  const buf = Buffer.alloc(24);
  buf.writeUInt32BE(24, 0);
  buf.write('ftypheic', 4, 'ascii');
  return buf;
}

function makeFakeAnimatedPngBuffer(): Buffer {
  return Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0, 0, 0, 8, 0x61, 0x63, 0x54, 0x4c, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0,
  ]);
}

test('should pick directly, validate errors without dialog, zoom/live-preview, retry failed save, and delete with confirmation', async ({
  page,
}) => {
  await openRoleCabinet(page, ROLE.CLIENT);
  let uploadCalls = 0;
  let deleteCalls = 0;
  let failUpload = true;
  let failDelete = true;
  const avatarPath = '/api/profile/avatar?v=1001';
  const uploadedPng = await makeWideTestPng(page, 320, 200);

  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.ROOT}`, (route) =>
    route.fulfill({ json: buildStubProfile(ROLE.CLIENT) }),
  );
  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.AVATAR}**`, (route) => {
    if (route.request().method() === 'POST') {
      uploadCalls += 1;
      if (failUpload) {
        return route.fulfill({ status: 500, json: { message: 'Сбой загрузки фото' } });
      }
      return route.fulfill({ json: buildStubProfile(ROLE.CLIENT, { avatarUrl: avatarPath }) });
    }
    if (route.request().method() === 'DELETE') {
      deleteCalls += 1;
      if (failDelete) {
        return route.fulfill({ status: 500, json: { message: 'Не удалось удалить фото' } });
      }
      return route.fulfill({ json: buildStubProfile(ROLE.CLIENT, { avatarUrl: null }) });
    }
    return route.fulfill({ contentType: 'image/png', body: uploadedPng });
  });

  await page.goto(APP_ROUTES.PROFILE);
  await expect(page.getByRole('button', { name: AVATAR_TEXTS.VIEW_PHOTO })).toHaveCount(0);
  await expect(page.getByRole('button', { name: AVATAR_TEXTS.DELETE })).toHaveCount(0);

  const fileChooserPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: AVATAR_TEXTS.BUTTON_ADD }).click();
  await fileChooserPromise;
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const fileInput = page.locator('input[type="file"]');
  await fileInput.setInputFiles({ name: 'bad.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') });
  const headerAlert = page.locator('main').getByRole('alert');
  await expect(headerAlert).toContainText(AVATAR_TEXTS.ERROR_TYPE);
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await fileInput.setInputFiles({ name: 'photo.heic', mimeType: 'image/heic', buffer: makeFakeHeicBuffer() });
  await expect(headerAlert).toContainText(AVATAR_TEXTS.ERROR_HEIC);

  await fileInput.setInputFiles({ name: 'anim.png', mimeType: 'image/png', buffer: makeFakeAnimatedPngBuffer() });
  await expect(headerAlert).toContainText(AVATAR_TEXTS.ERROR_ANIMATED);
  expect(uploadCalls).toBe(0);

  await fileInput.setInputFiles({ name: 'wide.png', mimeType: 'image/png', buffer: uploadedPng });
  const cropDialog = page.getByRole('dialog', { name: AVATAR_TEXTS.CROP_TITLE });
  await expect(cropDialog).toBeVisible();
  await expect(cropDialog.getByText(AVATAR_TEXTS.CROP_HINT)).toBeVisible();
  await expect(cropDialog.getByText(/Итоговый вид|Предпросмотр|Форматы JPEG/)).toHaveCount(0);
  await expect(cropDialog.getByRole('button', { name: AVATAR_TEXTS.DELETE })).toHaveCount(0);

  const dialogBox = await cropDialog.boundingBox();
  expect(dialogBox).not.toBeNull();
  expect(dialogBox?.width ?? 999).toBeLessThanOrEqual(520);

  await cropDialog.getByRole('button', { name: AVATAR_TEXTS.ZOOM_IN }).click();
  await expect(cropDialog.getByRole('button', { name: AVATAR_TEXTS.RESET_CROP })).toBeEnabled();

  const replaceChooserPromise = page.waitForEvent('filechooser');
  await cropDialog.getByRole('button', { name: AVATAR_TEXTS.REPLACE_FILE }).click();
  const replaceChooser = await replaceChooserPromise;
  await replaceChooser.setFiles({ name: 'bad.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') });
  await expect(cropDialog).toBeVisible();
  await expect(cropDialog.getByRole('alert')).toContainText(AVATAR_TEXTS.ERROR_TYPE);

  const validReplaceChooserPromise = page.waitForEvent('filechooser');
  await cropDialog.getByRole('button', { name: AVATAR_TEXTS.REPLACE_FILE }).click();
  const validReplaceChooser = await validReplaceChooserPromise;
  await validReplaceChooser.setFiles({ name: 'wide2.png', mimeType: 'image/png', buffer: uploadedPng });
  await expect(cropDialog.getByRole('alert')).toHaveCount(0);

  await cropDialog.getByRole('button', { name: AVATAR_TEXTS.ZOOM_IN }).click();
  await cropDialog.getByRole('button', { name: AVATAR_TEXTS.SAVE }).click();
  await expect(cropDialog.getByRole('alert')).toContainText('Сбой загрузки фото');
  await expect(cropDialog.getByRole('button', { name: AVATAR_TEXTS.RESET_CROP })).toBeEnabled();

  failUpload = false;
  await cropDialog.getByRole('button', { name: AVATAR_TEXTS.RESET_CROP }).click();
  await cropDialog.getByRole('button', { name: AVATAR_TEXTS.SAVE }).click();
  await expect(cropDialog).toBeHidden();
  await expect(page.locator('main img').first()).toHaveAttribute('src', avatarPath);
  await expect(page.locator('aside img').first()).toHaveAttribute('src', avatarPath);

  await page.getByRole('button', { name: AVATAR_TEXTS.DELETE }).click();
  const deleteDialog = page.getByRole('dialog', { name: AVATAR_TEXTS.DELETE_DIALOG_TITLE });
  await expect(deleteDialog.getByText(AVATAR_TEXTS.DELETE_DIALOG_TEXT)).toBeVisible();
  await deleteDialog.getByRole('button', { name: AVATAR_TEXTS.CANCEL }).click();
  await expect(page.locator('main img').first()).toHaveAttribute('src', avatarPath);
  expect(deleteCalls).toBe(0);

  await page.getByRole('button', { name: AVATAR_TEXTS.DELETE }).click();
  await deleteDialog.getByRole('button', { name: AVATAR_TEXTS.DELETE_CONFIRM, exact: true }).click();
  await expect(deleteDialog.getByRole('alert')).toContainText('Не удалось удалить фото');
  await expect(page.locator('main img').first()).toHaveAttribute('src', avatarPath);

  failDelete = false;
  await deleteDialog.getByRole('button', { name: AVATAR_TEXTS.DELETE_CONFIRM, exact: true }).click();
  await expect(deleteDialog).toBeHidden();
  await expect(page.locator('main img')).toHaveCount(0);
  await expect(page.getByRole('button', { name: AVATAR_TEXTS.DELETE })).toHaveCount(0);
});
