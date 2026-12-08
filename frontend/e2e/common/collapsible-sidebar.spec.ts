import path from 'node:path';
import { expect, test } from '@playwright/test';
import { ROLE } from '../../src/shared/session/auth-user';
import {
  expectNoOverflow,
  expectSidebarWidth,
  openRoleCabinet,
  ROLE_CASES,
} from '../support/collapsible-sidebar';

const DESKTOP_VIEWPORT = { width: 1440, height: 900 };
const MOBILE_VIEWPORT = { width: 375, height: 844 };
const EXPANDED_WIDTH = 240;
const COLLAPSED_WIDTH = 72;
const SHOT_DIR = path.resolve(
  'C:/Users/pavel/.gemini/antigravity/brain/19bdd87e-50b5-4b0a-be32-55d69810cc28/scratch',
);

for (const cfg of ROLE_CASES) {
  test(`should collapse, persist, show tooltips, and navigate to profile for ${cfg.role}`, async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await openRoleCabinet(page, cfg.role);
    await page.goto(cfg.startUrl);

    const sidebar = page.locator('aside');
    const nav = sidebar.getByRole('navigation', { name: cfg.navLabel });

    await expectSidebarWidth(page, EXPANDED_WIDTH);
    await expect(nav.getByRole('link', { name: cfg.firstItemLabel })).toHaveAttribute(
      'aria-current',
      'page',
    );
    const expandedProfile = sidebar.getByRole('link', { name: 'Профиль: Анна Тестова' });
    await expect(expandedProfile).toBeVisible();
    await expect(expandedProfile).not.toContainText(cfg.forbiddenRoleText);

    await sidebar.getByRole('button', { name: 'Свернуть меню' }).click();
    await expectSidebarWidth(page, COLLAPSED_WIDTH);
    await expect(page).toHaveURL(cfg.startUrl);
    await expect(nav.getByRole('link', { name: cfg.firstItemLabel })).toHaveAttribute(
      'aria-current',
      'page',
    );

    const navIconLink = nav.getByRole('link', { name: cfg.tooltipLabel });
    await navIconLink.hover();
    await expect(page.getByRole('tooltip', { name: cfg.tooltipLabel })).toBeVisible();

    const collapsedProfile = sidebar.getByRole('link', { name: 'Профиль', exact: true });
    await collapsedProfile.hover();
    await expect(page.getByRole('tooltip', { name: 'Профиль' })).toBeVisible();

    await navIconLink.click();
    await expect(page).toHaveURL(cfg.nextUrl);
    await expectSidebarWidth(page, COLLAPSED_WIDTH);

    await page.reload();
    await expectSidebarWidth(page, COLLAPSED_WIDTH);
    await expectNoOverflow(page, DESKTOP_VIEWPORT.width);

    await sidebar.getByRole('link', { name: 'Профиль', exact: true }).click();
    await expect(page).toHaveURL(cfg.profileUrl);

    await sidebar.getByRole('button', { name: 'Развернуть меню' }).click();
    await expectSidebarWidth(page, EXPANDED_WIDTH);
    await sidebar.getByRole('link', { name: 'Профиль: Анна Тестова' }).click();
    await expect(page).toHaveURL(cfg.profileUrl);
  });
}

test('should resize map surface and support light and dark themes cleanly on collapse and expand', async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP_VIEWPORT);
  await openRoleCabinet(page, ROLE.MANAGER);
  await page.goto('/manager/map');

  const mapBox = page.locator('.leaflet-container');
  await expect(mapBox).toBeVisible();
  const expandedMapWidth = Math.round((await mapBox.boundingBox())?.width ?? 0);

  await page.screenshot({ path: path.join(SHOT_DIR, 'step352-expanded-light.png') });
  await page.locator('aside').getByRole('button', { name: 'Свернуть меню' }).click();
  await expectSidebarWidth(page, COLLAPSED_WIDTH);

  await expect
    .poll(async () => Math.round((await mapBox.boundingBox())?.width ?? 0))
    .toBeGreaterThan(expandedMapWidth + 100);
  await expectNoOverflow(page, DESKTOP_VIEWPORT.width);
  await page.screenshot({ path: path.join(SHOT_DIR, 'step352-collapsed-light.png') });

  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'dark';
  });
  await page.screenshot({ path: path.join(SHOT_DIR, 'step352-collapsed-dark.png') });
  await page.locator('aside').getByRole('button', { name: 'Развернуть меню' }).click();
  await expectSidebarWidth(page, EXPANDED_WIDTH);
  await expectNoOverflow(page, DESKTOP_VIEWPORT.width);
  await page.screenshot({ path: path.join(SHOT_DIR, 'step352-expanded-dark.png') });
});

for (const cfg of ROLE_CASES) {
  test(`should keep mobile bottom navigation unchanged at 375px and navigate to profile for ${cfg.role}`, async ({
    page,
  }) => {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await openRoleCabinet(page, cfg.role);
    await page.goto(cfg.startUrl);

    await expect(page.locator('aside')).toBeHidden();
    await expect(page.getByRole('button', { name: /Свернуть меню|Развернуть меню/ })).toHaveCount(
      0,
    );
    const bottomNav = page.locator('[data-bottom-nav]');
    await expect(bottomNav).toBeVisible();
    await expectNoOverflow(page, MOBILE_VIEWPORT.width);

    if (cfg.role === ROLE.CLIENT) {
      await page.screenshot({ path: path.join(SHOT_DIR, 'step352-mobile-client.png') });
    }

    if (cfg.role === ROLE.MANAGER) {
      await bottomNav.getByRole('button', { name: 'Ещё' }).click();
      await page
        .getByRole('dialog', { name: 'Ещё' })
        .getByRole('link', { name: 'Профиль' })
        .click();
    } else {
      await bottomNav.getByRole('link', { name: 'Профиль' }).click();
    }
    await expect(page).toHaveURL(cfg.profileUrl);
  });
}
