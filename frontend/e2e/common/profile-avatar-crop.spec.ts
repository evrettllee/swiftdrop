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
        ctx.fillStyle = '#1e3a8a';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#f59e0b';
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

test('should validate invalid/HEIC/animated files, crop to 512x512 on save, view enlarged photo, and delete avatar', async ({
  page,
}) => {
  await openRoleCabinet(page, ROLE.CLIENT);
  let uploadCalls = 0;
  let uploadedBodyLength = 0;
  const avatarPath = '/api/profile/avatar?v=1001';
  const uploadedPng = await makeWideTestPng(page, 320, 200);

  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.ROOT}`, (route) =>
    route.fulfill({ json: buildStubProfile(ROLE.CLIENT) }),
  );
  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.AVATAR}**`, (route) => {
    if (route.request().method() === 'POST') {
      uploadCalls += 1;
      uploadedBodyLength = route.request().postDataBuffer()?.byteLength ?? 0;
      return route.fulfill({ json: buildStubProfile(ROLE.CLIENT, { avatarUrl: avatarPath }) });
    }
    if (route.request().method() === 'DELETE') {
      return route.fulfill({ json: buildStubProfile(ROLE.CLIENT, { avatarUrl: null }) });
    }
    return route.fulfill({ contentType: 'image/png', body: uploadedPng });
  });

  await page.goto(APP_ROUTES.PROFILE);
  await expect(page.getByRole('button', { name: AVATAR_TEXTS.VIEW_PHOTO })).toHaveCount(0);

  await page.getByRole('button', { name: AVATAR_TEXTS.BUTTON_ADD }).click();
  const dialog = page.getByRole('dialog', { name: AVATAR_TEXTS.DIALOG_TITLE });

  await dialog.locator('input[type="file"]').setInputFiles({ name: 'bad.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') });
  await expect(dialog.getByText(AVATAR_TEXTS.ERROR_TYPE)).toBeVisible();
  expect(uploadCalls).toBe(0);

  await dialog.locator('input[type="file"]').setInputFiles({ name: 'photo.heic', mimeType: 'image/heic', buffer: makeFakeHeicBuffer() });
  await expect(dialog.getByText(AVATAR_TEXTS.ERROR_HEIC)).toBeVisible();
  expect(uploadCalls).toBe(0);

  await dialog.locator('input[type="file"]').setInputFiles({ name: 'anim.png', mimeType: 'image/png', buffer: makeFakeAnimatedPngBuffer() });
  await expect(dialog.getByText(AVATAR_TEXTS.ERROR_ANIMATED)).toBeVisible();
  expect(uploadCalls).toBe(0);

  await dialog.locator('input[type="file"]').setInputFiles({ name: 'wide.png', mimeType: 'image/png', buffer: uploadedPng });
  const cropDialog = page.getByRole('dialog', { name: AVATAR_TEXTS.CROP_TITLE });
  await expect(cropDialog.getByText(AVATAR_TEXTS.CROP_HINT)).toBeVisible();
  await cropDialog.getByRole('button', { name: AVATAR_TEXTS.ZOOM_IN }).click();
  await expect(cropDialog.getByRole('button', { name: AVATAR_TEXTS.RESET_CROP })).toBeEnabled();
  expect(uploadCalls).toBe(0);

  await cropDialog.getByRole('button', { name: AVATAR_TEXTS.RESET_CROP }).click();
  await cropDialog.getByRole('button', { name: AVATAR_TEXTS.SAVE }).click();
  await expect(cropDialog).toBeHidden();
  expect(uploadCalls).toBe(1);
  expect(uploadedBodyLength).toBeGreaterThan(200);

  await expect(page.locator('main img').first()).toHaveAttribute('src', avatarPath);
  await expect(page.locator('aside img').first()).toHaveAttribute('src', avatarPath);

  const viewButton = page.getByRole('button', { name: AVATAR_TEXTS.VIEW_PHOTO });
  await viewButton.click();
  const viewerDialog = page.getByRole('dialog', { name: AVATAR_TEXTS.VIEW_DIALOG_TITLE });
  await expect(viewerDialog.getByRole('img', { name: AVATAR_TEXTS.VIEW_ALT })).toHaveAttribute('src', avatarPath);
  await viewerDialog.getByRole('button', { name: AVATAR_TEXTS.CLOSE_VIEW }).last().click();
  await expect(viewButton).toBeFocused();

  await page.getByRole('button', { name: AVATAR_TEXTS.BUTTON_EDIT }).click();
  await page.getByRole('dialog', { name: AVATAR_TEXTS.DIALOG_TITLE }).getByRole('button', { name: AVATAR_TEXTS.DELETE }).click();
  await expect(page.locator('main img')).toHaveCount(0);
  await expect(page.getByRole('button', { name: AVATAR_TEXTS.VIEW_PHOTO })).toHaveCount(0);
});

test('should disable avatar viewer when image URL fails to load and falls back to initials', async ({
  page,
}) => {
  await openRoleCabinet(page, ROLE.COURIER);
  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.ROOT}`, (route) =>
    route.fulfill({ json: buildStubProfile(ROLE.COURIER, { avatarUrl: '/api/profile/avatar?v=broken' }) }),
  );
  await page.route('**/api/profile/avatar?*', (route) => route.fulfill({ status: 404 }));

  await page.goto(APP_ROUTES.COURIER_PROFILE);
  await expect(page.locator('main img')).toHaveCount(0);
  await expect(page.locator('main').getByText('АТ', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: AVATAR_TEXTS.VIEW_PHOTO })).toHaveCount(0);
});
