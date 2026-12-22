import { expect, test } from '@playwright/test';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { registerClient } from '../support/client/client';
import { confirmSidebarLogout, signInWithUi } from '../support/cross-tab-auth';
import {
  createDeferred,
  createStandTicket,
  managerPostStandMessage,
  managerPostStandMessages,
} from '../support/support-test-api';
import { attachRealWsProxy } from '../support/ws-proxy';

const DESKTOP = { width: 1440, height: 900 };

test('should not restore previous account data when delayed recovery response arrives after account switch', async ({
  browser,
  context,
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  const clientA = await registerClient(page.request);
  const ticketA = await createStandTicket(
    page.request,
    'Секретный тикет A',
    'Приватное сообщение A',
  );
  await page.goto(APP_ROUTES.ORDERS);
  const tmpCtx = await browser.newContext({ baseURL: new URL(page.url()).origin });
  const clientB = await registerClient(tmpCtx.request);
  await tmpCtx.close();

  const held = createDeferred<void>();
  const release = createDeferred<void>();
  let holdNext = false;
  await page.route(`**${API_BASE_PATH}/support/tickets**`, async (route) => {
    if (!holdNext) {
      await route.continue();
      return;
    }
    holdNext = false;
    const response = await route.fetch();
    held.resolve();
    await release.promise;
    await route.fulfill({ response });
  });

  await page.goto(`${APP_ROUTES.SUPPORT}/${ticketA}`);
  await expect(page.getByText('Приватное сообщение A')).toBeVisible();

  holdNext = true;
  await page.goto(APP_ROUTES.SUPPORT);
  await held.promise;

  const tab2 = await context.newPage();
  await tab2.setViewportSize(DESKTOP);
  await tab2.goto(APP_ROUTES.ORDERS);
  await confirmSidebarLogout(tab2);
  await signInWithUi(tab2, clientB.email, clientB.password);
  await expect(tab2).toHaveURL(APP_ROUTES.ORDERS);
  await expect(page).toHaveURL(APP_ROUTES.ORDERS);

  release.resolve();
  await page.goto(APP_ROUTES.SUPPORT);
  await expect(page.getByText('Секретный тикет A')).toHaveCount(0);
  await expect(page.getByText(clientA.email)).toHaveCount(0);
  await page.goto(APP_ROUTES.PROFILE);
  await expect(page.getByText(clientB.email, { exact: true }).first()).toBeVisible();
});

test('should recover multi-page missed support messages without gaps or duplicates', async ({
  browser,
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  const proxy = await attachRealWsProxy(page);
  await registerClient(page.request);
  const ticketId = await createStandTicket(page.request, 'Длинная история', 'Сообщение 0');

  await page.goto(`${APP_ROUTES.SUPPORT}/${ticketId}`);
  await expect(page.getByText('Сообщение 0')).toBeVisible();
  await expect.poll(() => proxy.getStats().ticketJoinAcks).toBeGreaterThanOrEqual(1);

  const beforeJoins = proxy.getStats().ticketJoinAcks;
  await proxy.dropAndHold();
  await expect.poll(() => proxy.getStats().active).toBe(0);

  await managerPostStandMessages(
    browser,
    ticketId,
    Array.from({ length: 32 }, (_, i) => `Пропущенное ${i + 1}`),
  );

  proxy.releaseHold();
  await expect
    .poll(() => proxy.getStats().ticketJoinAcks, { timeout: 15_000 })
    .toBeGreaterThan(beforeJoins);
  await expect(page.locator('main').getByText('Пропущенное 32', { exact: true })).toHaveCount(1);

  const log = page.getByRole('log');
  await log.evaluate((el) => {
    el.scrollTop = 0;
    el.dispatchEvent(new Event('scroll'));
  });
  await expect(page.locator('main').getByText('Сообщение 0', { exact: true })).toHaveCount(1);
  await expect(page.locator('main').getByText('Пропущенное 1', { exact: true })).toHaveCount(1);
  await expect(page.locator('main').getByText('Пропущенное 32', { exact: true })).toHaveCount(1);
});

test('should not let a failed visibility recovery block subsequent reconnect notification recovery', async ({
  browser,
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  const proxy = await attachRealWsProxy(page);
  await registerClient(page.request);
  const ticketId = await createStandTicket(page.request, 'Проверка cooldown', 'Начало');
  await page.goto(APP_ROUTES.NOTIFICATIONS);
  await expect(page.getByText('Пока нет уведомлений')).toBeVisible();
  await expect.poll(() => proxy.getStats().namespaceConnects).toBeGreaterThanOrEqual(1);

  const beforeConnects = proxy.getStats().namespaceConnects;
  let failUnread = true;
  await page.route(`**${API_BASE_PATH}/notifications/unread-count`, (route) =>
    failUnread ? route.abort('failed') : route.continue(),
  );

  await proxy.dropAndHold();
  await expect.poll(() => proxy.getStats().active).toBe(0);
  await managerPostStandMessage(browser, ticketId, 'Новое после сбоя');

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
  });

  failUnread = false;
  proxy.releaseHold();
  await expect.poll(() => proxy.getStats().namespaceConnects).toBeGreaterThan(beforeConnects);
  await expect(page.getByRole('button', { name: 'Уведомления: 1', exact: true })).toBeVisible();
});

test('should refresh client order list after socket reconnect while tab stays visible', async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  const proxy = await attachRealWsProxy(page);
  await registerClient(page.request);

  let ordersFetches = 0;
  page.on('request', (req) => {
    if (req.url().includes('/api/orders?')) ordersFetches += 1;
  });

  await page.goto(APP_ROUTES.ORDERS);
  await expect.poll(() => proxy.getStats().namespaceConnects).toBeGreaterThanOrEqual(1);
  const beforeFetches = ordersFetches;
  const beforeConnects = proxy.getStats().namespaceConnects;

  await proxy.dropAndHold();
  await expect.poll(() => proxy.getStats().active).toBe(0);
  proxy.releaseHold();
  await expect.poll(() => proxy.getStats().namespaceConnects).toBeGreaterThan(beforeConnects);
  await expect.poll(() => ordersFetches).toBeGreaterThan(beforeFetches);
});
