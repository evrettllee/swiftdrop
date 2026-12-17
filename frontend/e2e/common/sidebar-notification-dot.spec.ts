import { expect, type Locator, test } from '@playwright/test';
import { SOCKET_EVENTS } from '../../src/shared/realtime/socket-events';
import { ROLE } from '../../src/shared/session/auth-user';
import {
  buildSampleItemsForRole,
  makeRawNotification,
  ROLE_NOTIFICATIONS_ROUTES,
  setupNotificationsStub,
} from '../support/notifications';

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 375, height: 844 };
const DOT_SIZE_PX = 8;
const ROLES = [ROLE.CLIENT, ROLE.COURIER, ROLE.MANAGER, ROLE.ADMIN] as const;

async function expectSidebarUnreadDot(link: Locator, unreadCount: number): Promise<void> {
  const unit = unreadCount === 1 ? 'непрочитанное' : 'непрочитанных';
  await expect(link).toHaveAttribute('aria-label', `Уведомления, ${unreadCount} ${unit}`);
  const dot = link.locator('[data-unread-dot]');
  await expect(dot).toHaveCount(1);
  const box = await dot.boundingBox();
  expect(box?.width).toBe(DOT_SIZE_PX);
  expect(box?.height).toBe(DOT_SIZE_PX);
  const text = await link.textContent();
  expect(text ?? '').not.toMatch(/\d/);
}

for (const role of ROLES) {
  test(`should render 8px sidebar dot and numeric topbar bells for ${role}`, async ({ page }) => {
    const items = buildSampleItemsForRole(role);
    const unreadCount = items.filter((item) => !item.isRead).length;
    await setupNotificationsStub(page, role, items);
    await page.setViewportSize(DESKTOP);
    await page.goto(ROLE_NOTIFICATIONS_ROUTES[role]);

    const sidebar = page.locator('aside');
    const link = sidebar.getByRole('link', { name: /Уведомления/ });
    await expectSidebarUnreadDot(link, unreadCount);
    await expect(link).toContainText('Уведомления');

    const desktopBell = page.getByRole('button', {
      name: `Уведомления: ${unreadCount}`,
      exact: true,
    });
    await expect(desktopBell).toContainText(String(unreadCount));

    await sidebar.getByRole('button', { name: 'Свернуть меню' }).click();
    await expectSidebarUnreadDot(link, unreadCount);
    await expect(link).toHaveText('');

    await page.setViewportSize(MOBILE);
    const mobileBell = page
      .locator('header')
      .getByRole('link', { name: `Уведомления: ${unreadCount}`, exact: true });
    await expect(mobileBell).toContainText(String(unreadCount));
  });
}

test('should toggle sidebar dot on zero unread, realtime update, and mark-all-read', async ({
  page,
}) => {
  const initialRead = [makeRawNotification(1, { isRead: true, readAt: new Date().toISOString() })];
  const state = await setupNotificationsStub(page, ROLE.CLIENT, initialRead);
  await page.setViewportSize(DESKTOP);
  await page.goto(ROLE_NOTIFICATIONS_ROUTES[ROLE.CLIENT]);

  const sidebar = page.locator('aside');
  const link = sidebar.getByRole('link', { name: /Уведомления/ });
  await expect(link.locator('[data-unread-dot]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Уведомления', exact: true })).toBeVisible();

  const incoming = makeRawNotification(2, { title: 'Новое уведомление' });
  state.items.unshift(incoming);
  state.socket.push(SOCKET_EVENTS.NOTIFICATION_NEW, { notification: incoming });

  await expectSidebarUnreadDot(link, 1);
  await expect(page.getByRole('button', { name: 'Уведомления: 1', exact: true })).toContainText(
    '1',
  );

  await sidebar.getByRole('button', { name: 'Свернуть меню' }).click();
  await expectSidebarUnreadDot(link, 1);

  await page.getByRole('button', { name: 'Прочитать все' }).click();
  await expect(link.locator('[data-unread-dot]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Уведомления', exact: true })).toBeVisible();
});
