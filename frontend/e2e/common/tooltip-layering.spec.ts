import { expect, type Locator, type Page, test } from '@playwright/test';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { openRoleCabinet, ROLE_CASES } from '../support/collapsible-sidebar';

const DESKTOP = { width: 1440, height: 900 };

async function collapseSidebar(sidebar: Locator): Promise<void> {
  await sidebar.getByRole('button', { name: 'Свернуть меню' }).click();
  await expect(sidebar).toHaveAttribute('data-collapsed', 'true');
  await sidebar.evaluate((el) =>
    Promise.all(el.getAnimations().map((animation) => animation.finished)),
  );
}

async function expectTopPortalTooltip(page: Page, trigger: Locator, label: string): Promise<void> {
  await trigger.hover();
  const tooltip = page.getByRole('tooltip', { name: label });
  await expect(tooltip).toBeVisible();

  const metrics = await tooltip.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const cx = Math.round(rect.left + rect.width / 2);
    const cy = Math.round(rect.top + rect.height / 2);
    const prevPointerEvents = el.style.pointerEvents;
    el.style.pointerEvents = 'auto';
    const hit = document.elementFromPoint(cx, cy);
    el.style.pointerEvents = prevPointerEvents;

    return {
      parentTag: el.parentElement?.tagName ?? '',
      position: getComputedStyle(el).position,
      right: rect.right,
      bottom: rect.bottom,
      top: rect.top,
      left: rect.left,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      isHit: hit !== null && (hit === el || el.contains(hit)),
    };
  });

  expect(metrics.parentTag).toBe('BODY');
  expect(metrics.position).toBe('fixed');
  expect(metrics.left).toBeGreaterThanOrEqual(8);
  expect(metrics.top).toBeGreaterThanOrEqual(8);
  expect(metrics.right).toBeLessThanOrEqual(metrics.viewportWidth - 8);
  expect(metrics.bottom).toBeLessThanOrEqual(metrics.viewportHeight - 8);
  expect(metrics.isHit).toBe(true);
}

for (const cfg of ROLE_CASES) {
  test(`should portal fixed tooltip above content and dismiss on escape for ${cfg.role}`, async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await openRoleCabinet(page, cfg.role);
    await page.goto(cfg.startUrl);

    const sidebar = page.locator('aside');
    const collapseButton = sidebar.getByRole('button', { name: 'Свернуть меню' });
    await expectTopPortalTooltip(page, collapseButton, 'Свернуть меню');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('tooltip', { name: 'Свернуть меню' })).toHaveCount(0);

    await collapseSidebar(sidebar);
    const navLink = sidebar
      .getByRole('navigation', { name: cfg.navLabel })
      .getByRole('link', { name: cfg.tooltipLabel });
    await expectTopPortalTooltip(page, navLink, cfg.tooltipLabel);

    await navLink.focus();
    await expect(page.getByRole('tooltip', { name: cfg.tooltipLabel })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('tooltip', { name: cfg.tooltipLabel })).toHaveCount(0);
  });
}

test('should layer sidebar tooltip above leaflet map and table surfaces while yielding to modal dialog', async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  await openRoleCabinet(page, ROLE.MANAGER);
  await page.goto(APP_ROUTES.MANAGER_MAP);
  await expect(page.locator('.leaflet-container')).toBeVisible();

  await collapseSidebar(page.locator('aside'));
  const ordersNav = page
    .locator('aside')
    .getByRole('navigation', { name: 'Меню менеджера' })
    .getByRole('link', { name: 'Заказы' });
  await expectTopPortalTooltip(page, ordersNav, 'Заказы');

  await page.unrouteAll();
  await openRoleCabinet(page, ROLE.CLIENT);
  await page.goto(`${APP_ROUTES.SUPPORT}?new=1`);
  const modal = page.getByRole('dialog', { name: 'Новое обращение' });
  await expect(modal).toBeVisible();
  const isModalTopLayer = await modal.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const hit = document.elementFromPoint(
      Math.round(rect.left + rect.width / 2),
      Math.round(rect.top + rect.height / 2),
    );
    return hit !== null && (hit === el || el.contains(hit));
  });
  expect(isModalTopLayer).toBe(true);
});
