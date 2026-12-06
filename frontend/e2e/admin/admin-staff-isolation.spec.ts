import { expect, test } from '@playwright/test';
import { FORBIDDEN_TEXTS } from '../../src/pages/forbidden/config/texts';
import { SOCKET_EVENTS } from '../../src/shared/realtime/socket-events';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { adminMenu, openAsAdmin } from '../support/admin/admin';
import { managerMenu, openAsManager } from '../support/manager/manager';

const MANAGER_URLS = [
  APP_ROUTES.MANAGER_ORDERS,
  '/manager/orders/48231',
  APP_ROUTES.MANAGER_MAP,
  APP_ROUTES.MANAGER_SUPPORT,
  APP_ROUTES.MANAGER_ZONES,
  APP_ROUTES.MANAGER_ANALYTICS,
  APP_ROUTES.MANAGER_NOTIFICATIONS,
  APP_ROUTES.MANAGER_PROFILE,
];

const MANAGER_NAV_DESTINATIONS = [
  { name: /^Заказы/, path: APP_ROUTES.MANAGER_ORDERS },
  { name: 'Карта курьеров', path: APP_ROUTES.MANAGER_MAP },
  { name: /^Поддержка/, path: APP_ROUTES.MANAGER_SUPPORT },
  { name: 'Зоны', path: APP_ROUTES.MANAGER_ZONES },
  { name: 'Аналитика', path: APP_ROUTES.MANAGER_ANALYTICS },
  { name: 'Уведомления', path: APP_ROUTES.MANAGER_NOTIFICATIONS },
];

const ADMIN_NAV_DESTINATIONS = [
  { name: 'Пользователи', path: APP_ROUTES.ADMIN_USERS },
  { name: 'Тарифы', path: APP_ROUTES.ADMIN_TARIFFS },
  { name: 'Аналитика', path: APP_ROUTES.ADMIN_ANALYTICS },
  { name: 'Уведомления', path: APP_ROUTES.ADMIN_NOTIFICATIONS },
];

const EVENT_WAIT_MS = 1_000;

test('should show the 403 page to an admin on the pages of the manager', async ({ page }) => {
  await openAsAdmin(page);

  for (const path of MANAGER_URLS) {
    await page.goto(path);

    await expect(
      page.getByRole('heading', { name: FORBIDDEN_TEXTS.FORBIDDEN_TITLE }),
    ).toBeVisible();
  }
});

test('should not load the counts of the staff nor react to its events for an admin', async ({
  page,
}) => {
  const { requests, socket } = await openAsAdmin(page);
  await page.goto(APP_ROUTES.ADMIN_USERS);
  await expect(page.getByRole('heading', { level: 1, name: 'Пользователи' })).toBeVisible();

  const menu = adminMenu(page);
  for (const destination of ADMIN_NAV_DESTINATIONS) {
    await expect(menu.getByRole('link', { name: destination.name })).toHaveAttribute(
      'href',
      destination.path,
    );
  }
  await expect(menu.getByRole('link')).toHaveCount(ADMIN_NAV_DESTINATIONS.length);
  await expect(menu.getByRole('link', { name: 'Карта курьеров' })).toHaveCount(0);
  await expect(menu.getByRole('link', { name: 'Зоны' })).toHaveCount(0);

  socket.push(SOCKET_EVENTS.STAFF_ORDER, {
    orderId: 48231,
    kind: 'status',
    status: 'awaiting_manual_assignment',
    statusChangedAt: '2026-10-26T12:00:00.000Z',
    courierId: null,
  });
  socket.push(SOCKET_EVENTS.SUPPORT_TICKET, {
    ticketId: 17,
    kind: 'closed',
    awaitingStaff: false,
    status: 'closed',
  });
  await page.waitForTimeout(EVENT_WAIT_MS);

  expect(requests).toEqual({ orderCounts: 0, supportCounts: 0 });
  expect(socket.joins).toEqual([]);
  expect(socket.ticketJoins).toEqual([]);
});

test('should expose manager destinations only and keep admin routes excluded from manager navigation', async ({
  page,
}) => {
  const { counts } = await openAsManager(page);
  await page.goto(APP_ROUTES.MANAGER_ORDERS);

  const menu = managerMenu(page);
  for (const destination of MANAGER_NAV_DESTINATIONS) {
    await expect(menu.getByRole('link', { name: destination.name })).toHaveAttribute(
      'href',
      destination.path,
    );
  }
  await expect(menu.getByRole('link')).toHaveCount(MANAGER_NAV_DESTINATIONS.length);
  await expect(menu.getByRole('link', { name: 'Пользователи' })).toHaveCount(0);
  await expect(menu.getByRole('link', { name: 'Тарифы' })).toHaveCount(0);

  const profile = page.getByRole('link', { name: /^Профиль:/ });
  await expect(profile).toBeVisible();
  await expect(profile).not.toContainText('Менеджер');
  await expect(page.getByRole('link', { name: /Администратор/ })).toHaveCount(0);
  await expect.poll(() => counts.orderRequests).toBeGreaterThan(0);
});
