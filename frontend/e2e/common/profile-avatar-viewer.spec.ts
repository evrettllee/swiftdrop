import { expect, type Page, test } from '@playwright/test';
import { PROFILE_API_PATHS } from '../../src/pages/profile/api/profile-api';
import { AVATAR_TEXTS } from '../../src/pages/profile/config/avatar';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { ROLE_HOME_ROUTE } from '../../src/shared/routes/role-home';
import { ROLE, type Role } from '../../src/shared/session/auth-user';
import { openRoleCabinet } from '../support/collapsible-sidebar';
import { buildStubProfile } from '../support/stub-session';

const ROLES: readonly Role[] = [ROLE.CLIENT, ROLE.COURIER, ROLE.MANAGER, ROLE.ADMIN];

const PROFILE_ROUTE_BY_ROLE: Record<Role, string> = {
  [ROLE.CLIENT]: '/profile',
  [ROLE.COURIER]: '/courier/profile',
  [ROLE.MANAGER]: '/manager/profile',
  [ROLE.ADMIN]: '/admin/profile',
};

async function makeTestAvatarPng(page: Page, kind: 'white' | 'transparent'): Promise<Buffer> {
  const base64 = await page.evaluate((mode) => {
    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 200;
    const ctx = canvas.getContext('2d');
    if (ctx !== null && mode === 'white') {
      ctx.fillStyle = '#fcfcfd';
      ctx.fillRect(0, 0, 200, 200);
    } else if (ctx !== null) {
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(100, 100, 56, 0, Math.PI * 2);
      ctx.stroke();
    }
    return canvas.toDataURL('image/png').split(',')[1] ?? '';
  }, kind);
  return Buffer.from(base64, 'base64');
}

async function stubAvatarRoutes(page: Page, pngBuffer: Buffer, version: string): Promise<void> {
  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.ROOT}`, (route) =>
    route.fulfill({ json: buildStubProfile(ROLE.CLIENT, { avatarUrl: `/api/profile/avatar?v=${version}` }) }),
  );
  await page.route('**/api/profile/avatar?*', (route) => route.fulfill({ contentType: 'image/png', body: pngBuffer }));
}

test('should open circular dark-graphite viewer, stay responsive on mobile, and close without corner leakage', async ({
  page,
}) => {
  await openRoleCabinet(page, ROLE.CLIENT);
  await stubAvatarRoutes(page, await makeTestAvatarPng(page, 'white'), '2002');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(PROFILE_ROUTE_BY_ROLE[ROLE.CLIENT]);

  const trigger = page.getByRole('button', { name: AVATAR_TEXTS.VIEW_PHOTO });
  await trigger.click();
  const viewer = page.getByRole('dialog', { name: AVATAR_TEXTS.CURRENT_ALT });
  await expect(viewer).toHaveAttribute('data-theme', 'dark');
  const img = viewer.getByRole('img', { name: AVATAR_TEXTS.VIEW_ALT });
  await expect(img).toBeVisible();

  const metrics = await img.evaluate((el: HTMLImageElement) => {
    const frame = el.parentElement;
    if (frame === null) return null;
    const fs = getComputedStyle(frame);
    const fr = frame.getBoundingClientRect();
    return {
      overflow: fs.overflow,
      boxShadow: fs.boxShadow,
      width: Math.round(fr.width),
      height: Math.round(fr.height),
      objectFit: getComputedStyle(el).objectFit,
    };
  });
  expect(metrics?.overflow).toBe('hidden');
  expect(metrics?.objectFit).toBe('cover');
  expect(metrics?.boxShadow).not.toBe('none');
  expect(metrics?.width).toBe(metrics?.height);
  expect(metrics?.width ?? 0).toBeGreaterThanOrEqual(320);

  const closeBox = await viewer.getByRole('button', { name: AVATAR_TEXTS.CLOSE_VIEW }).boundingBox();
  const frameBox = await img.evaluate((el) => el.parentElement?.getBoundingClientRect() ?? null);
  expect(closeBox !== null && frameBox !== null).toBe(true);
  if (closeBox !== null && frameBox !== null) {
    const overlaps =
      closeBox.x < frameBox.right &&
      closeBox.x + closeBox.width > frameBox.left &&
      closeBox.y < frameBox.bottom &&
      closeBox.y + closeBox.height > frameBox.top;
    expect(overlaps).toBe(false);
  }

  await img.click();
  await expect(viewer).toBeVisible();
  await page.mouse.click(24, 24);
  await expect(viewer).toBeHidden();
  await expect(trigger).toBeFocused();

  await page.setViewportSize({ width: 375, height: 844 });
  await trigger.click();
  await expect(img).toBeVisible();
  const mobileBox = await img.evaluate((el) => el.parentElement?.getBoundingClientRect() ?? null);
  expect(Math.round(mobileBox?.width ?? 0)).toBe(Math.round(mobileBox?.height ?? -1));
  expect(mobileBox?.width ?? 999).toBeLessThanOrEqual(375);

  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await expect(trigger).toBeFocused();
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('');
});

test('should render broken-image fallback across all four role profiles and keep sidebar navigation', async ({
  page,
}) => {
  for (const role of ROLES) {
    await openRoleCabinet(page, role);
    await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.ROOT}`, (route) =>
      route.fulfill({ json: buildStubProfile(role, { avatarUrl: '/api/profile/avatar?v=broken' }) }),
    );
    await page.route('**/api/profile/avatar?*', (route) => route.fulfill({ status: 404 }));
    await page.goto(ROLE_HOME_ROUTE[role]);
    await page.locator('aside').getByRole('link', { name: /^Профиль:/ }).click();
    await expect(page).toHaveURL(PROFILE_ROUTE_BY_ROLE[role]);
    await expect(page.getByRole('button', { name: AVATAR_TEXTS.VIEW_PHOTO })).toHaveCount(0);
    await expect(page.locator('main').getByText('АТ', { exact: true }).first()).toBeVisible();
  }
});

test('should frame transparent profile avatar with neutral circular surface and boundary in viewer', async ({
  page,
}) => {
  await openRoleCabinet(page, ROLE.CLIENT);
  await stubAvatarRoutes(page, await makeTestAvatarPng(page, 'transparent'), 'transparent');
  await page.goto(PROFILE_ROUTE_BY_ROLE[ROLE.CLIENT]);
  await page.getByRole('button', { name: AVATAR_TEXTS.VIEW_PHOTO }).click();

  const viewer = page.getByRole('dialog', { name: AVATAR_TEXTS.CURRENT_ALT });
  const img = viewer.getByRole('img', { name: AVATAR_TEXTS.VIEW_ALT });
  await expect(img).toBeVisible();
  const styles = await img.evaluate((el: HTMLImageElement) => {
    const f = el.parentElement;
    return f === null ? null : { bg: getComputedStyle(f).backgroundColor, shadow: getComputedStyle(f).boxShadow };
  });
  expect(styles?.bg).not.toBe('rgba(0, 0, 0, 0)');
  expect(styles?.shadow).not.toBe('none');
  await viewer.getByRole('button', { name: AVATAR_TEXTS.CLOSE_VIEW }).click();
  await expect(viewer).toBeHidden();
});
