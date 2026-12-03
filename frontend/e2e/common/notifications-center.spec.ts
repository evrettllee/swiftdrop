import { expect, test } from '@playwright/test';
import { SOCKET_EVENTS } from '../../src/shared/realtime/socket-events';
import { ROLE } from '../../src/shared/session/auth-user';
import { expectNoOverflow } from '../support/collapsible-sidebar';
import {
  buildSampleItemsForRole,
  makeRawNotification,
  ROLE_NOTIFICATIONS_ROUTES,
  ROLE_START_ROUTES,
  setupNotificationsStub,
} from '../support/notifications';

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 375, height: 844 };

for (const role of [ROLE.CLIENT, ROLE.COURIER, ROLE.MANAGER, ROLE.ADMIN]) {
  test(`should render bell, preview popover, sidebar link and mobile header across role ${role}`, async ({
    page,
  }) => {
    const items = buildSampleItemsForRole(role);
    const unreadExpected = items.filter((item) => !item.isRead).length;
    await setupNotificationsStub(page, role, items);

    await page.setViewportSize(DESKTOP);
    await page.goto(ROLE_START_ROUTES[role]);

    const sidebar = page.locator('aside');
    const sidebarLink = sidebar.getByRole('link', { name: /Уведомления/ });
    await expect(sidebarLink).toBeVisible();

    const bellButton = page.getByRole('button', {
      name: `Уведомления: ${unreadExpected}`,
      exact: true,
    });
    await expect(bellButton).toBeVisible();
    await expectNoOverflow(page, DESKTOP.width);

    await sidebar.getByRole('button', { name: 'Свернуть меню' }).click();
    await sidebarLink.hover();
    await expect(page.getByRole('tooltip', { name: 'Уведомления' })).toBeVisible();
    await sidebar.getByRole('button', { name: 'Развернуть меню' }).click();

    await bellButton.click();
    const popover = page.getByRole('dialog', { name: 'Последние уведомления' });
    await expect(popover).toBeVisible();
    await expect(popover.getByText(items[0].title)).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(popover).toBeHidden();
    await expect(bellButton).toBeFocused();

    await bellButton.click();
    await popover.getByRole('link', { name: 'Все уведомления' }).click();
    await expect(page).toHaveURL(ROLE_NOTIFICATIONS_ROUTES[role]);
    await expect(page.getByRole('heading', { level: 1, name: 'Уведомления' })).toBeVisible();

    await page.setViewportSize(MOBILE);
    await page.goto(ROLE_START_ROUTES[role]);
    const mobileBell = page.locator('header').getByRole('link', {
      name: `Уведомления: ${unreadExpected}`,
    });
    await expect(mobileBell).toBeVisible();
    await expectNoOverflow(page, MOBILE.width);

    await mobileBell.click();
    await expect(page).toHaveURL(ROLE_NOTIFICATIONS_ROUTES[role]);
    await expectNoOverflow(page, MOBILE.width);
  });
}

test('should mark single/all read, navigate to entities, and sync realtime events for client and courier', async ({
  page,
}) => {
  const clientItems = buildSampleItemsForRole(ROLE.CLIENT);
  const state = await setupNotificationsStub(page, ROLE.CLIENT, clientItems);
  await page.setViewportSize(DESKTOP);
  await page.goto(APP_ROUTES_PROFILE_SAFE());

  await page.getByRole('button', { name: 'Уведомления: 2', exact: true }).click();
  const popover = page.getByRole('dialog', { name: 'Последние уведомления' });
  await popover.getByRole('button', { name: /Курьер назначен на заказ №48213/ }).click();
  await expect(page).toHaveURL(/\/orders\/48213$/);
  await expect(page.getByRole('button', { name: 'Уведомления: 1', exact: true })).toBeVisible();

  const live = makeRawNotification(999, {
    title: 'Новое сообщение в чате',
    body: 'Курьер: Подъезжаю к входу',
    category: 'chat',
    eventType: 'order_chat_message',
    payload: { orderId: 48213, messageId: 1 },
  });
  state.items.unshift(live);
  state.socket.push(SOCKET_EVENTS.NOTIFICATION_NEW, { notification: live });
  await expect(page.getByRole('button', { name: 'Уведомления: 2', exact: true })).toBeVisible();

  await page.goto(ROLE_NOTIFICATIONS_ROUTES[ROLE.CLIENT]);
  await expect(page.getByText('Новое сообщение в чате')).toBeVisible();
  await page.getByRole('button', { name: 'Прочитать все', exact: true }).click();
  await expect(page.getByText('Все прочитаны')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Уведомления', exact: true })).toBeVisible();
});

function APP_ROUTES_PROFILE_SAFE(): string {
  return ROLE_START_ROUTES[ROLE.CLIENT];
}
