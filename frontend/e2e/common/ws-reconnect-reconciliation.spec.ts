import { expect, test } from '@playwright/test';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { registerClient } from '../support/client/client';
import { confirmSidebarLogout } from '../support/cross-tab-auth';
import { createStandTicket, managerPostStandMessage } from '../support/support-test-api';
import { attachRealWsProxy } from '../support/ws-proxy';

const DESKTOP = { width: 1440, height: 900 };

test('should recover real support messages, notifications and keep one socket across repeated reconnects', async ({
  browser,
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  const proxy = await attachRealWsProxy(page);
  await registerClient(page.request);
  const ticketId = await createStandTicket(
    page.request,
    'Проверка переподключения',
    'Начальное сообщение клиента',
  );

  let messageFetches = 0;
  let unreadFetches = 0;
  page.on('request', (req) => {
    if (req.url().includes(`/api/support/tickets/${ticketId}/messages`)) messageFetches += 1;
    if (req.url().includes('/api/notifications/unread-count')) unreadFetches += 1;
  });

  await page.goto(`${APP_ROUTES.SUPPORT}/${ticketId}`);
  await expect(page.getByText('Начальное сообщение клиента')).toBeVisible();
  await expect.poll(() => proxy.getStats().ticketJoinAcks).toBeGreaterThanOrEqual(1);

  for (let cycle = 1; cycle <= 3; cycle += 1) {
    const beforeJoins = proxy.getStats().ticketJoinAcks;
    const beforeMessages = messageFetches;
    const beforeUnread = unreadFetches;

    await proxy.dropAndHold();
    await expect.poll(() => proxy.getStats().active).toBe(0);

    const text = `Ответ менеджера цикл ${cycle}`;
    await managerPostStandMessage(browser, ticketId, text, { closeTicket: cycle === 3 });

    proxy.releaseHold();
    await expect.poll(() => proxy.getStats().ticketJoinAcks).toBeGreaterThan(beforeJoins);
    await expect(page.locator('main').getByText(text, { exact: true })).toHaveCount(1);
    expect(proxy.getStats().active).toBeLessThanOrEqual(1);
    expect(messageFetches - beforeMessages).toBeLessThanOrEqual(2);
    expect(unreadFetches - beforeUnread).toBeLessThanOrEqual(2);
  }

  await expect(page.getByText('Закрыто').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Уведомления:/ })).toBeVisible();
});

test('should synchronize logout via BroadcastChannel when localStorage is unavailable', async ({
  context,
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  await context.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('storage blocked');
      },
    });
  });

  await registerClient(page.request);
  const tab2 = await context.newPage();
  await tab2.setViewportSize(DESKTOP);
  await page.goto(APP_ROUTES.ORDERS);
  await tab2.goto(APP_ROUTES.PROFILE);
  await expect(page).toHaveURL(APP_ROUTES.ORDERS);
  await expect(tab2).toHaveURL(APP_ROUTES.PROFILE);

  await confirmSidebarLogout(page);
  await expect(tab2).toHaveURL(/\/auth/);
});

test('should reconcile notification center on tab resume without reload', async ({
  browser,
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  await registerClient(page.request);
  const ticketId = await createStandTicket(
    page.request,
    'Проверка вкладки',
    'Начальное сообщение клиента',
  );
  await page.goto(APP_ROUTES.NOTIFICATIONS);
  await expect(page.getByText('Пока нет уведомлений')).toBeVisible();

  await managerPostStandMessage(browser, ticketId, 'Ответ для неактивной вкладки');

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
  });

  await expect(page.getByText(/Ответ поддержки|поддержк/i).first()).toBeVisible();
});
