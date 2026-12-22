import { expect, test } from '@playwright/test';
import { AUTH_API_PATHS } from '../../src/shared/api/endpoints/auth';
import {
  API_BASE_PATH,
  CSRF_HEADER_NAME,
  CSRF_HEADER_VALUE,
} from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { registerClient } from '../support/client/client';
import { confirmSidebarLogout, signInWithUi, waitForAuthMeStatus } from '../support/cross-tab-auth';
import { STAND } from '../support/stand';

const DESKTOP = { width: 1440, height: 900 };

test('should keep initiating browser signed in and revoke other device on session replacement', async ({
  browser,
  context,
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  const client = await registerClient(page.request);
  await page.goto(APP_ROUTES.PROFILE);
  const origin = new URL(page.url()).origin;

  const otherDevice = await browser.newContext({ baseURL: origin });
  try {
    const otherPage = await otherDevice.newPage();
    await otherPage.setViewportSize(DESKTOP);
    await signInWithUi(otherPage, client.email, client.password);
    await expect(otherPage).toHaveURL(APP_ROUTES.ORDERS);

    const tab2 = await context.newPage();
    await tab2.setViewportSize(DESKTOP);
    await tab2.goto(APP_ROUTES.ORDERS);
    await expect(tab2).toHaveURL(APP_ROUTES.ORDERS);

    const endRes = await page.request.post(`${API_BASE_PATH}/profile/sessions/end-others`, {
      headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE },
      data: { currentPassword: client.password },
    });
    expect(endRes.ok()).toBe(true);

    await waitForAuthMeStatus(page, 200);
    await waitForAuthMeStatus(tab2, 200);
    await waitForAuthMeStatus(otherPage, 401);
  } finally {
    await otherDevice.close();
  }
});

test('should reconcile inactive tab after missed broadcast message on resume', async ({
  browser,
  context,
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  const clientA = await registerClient(page.request);
  await page.goto(APP_ROUTES.ORDERS);
  const tempCtx = await browser.newContext({ baseURL: new URL(page.url()).origin });
  const clientB = await registerClient(tempCtx.request);
  await tempCtx.close();

  const tab2 = await context.newPage();
  await tab2.setViewportSize(DESKTOP);
  await tab2.addInitScript(() => {
    Object.defineProperty(window, 'BroadcastChannel', { configurable: true, value: undefined });
  });
  await tab2.goto(APP_ROUTES.PROFILE);
  await expect(tab2.getByText(clientA.email, { exact: true }).first()).toBeVisible();

  await confirmSidebarLogout(page);
  await signInWithUi(page, clientB.email, clientB.password);
  await expect(page).toHaveURL(APP_ROUTES.ORDERS);

  await tab2.evaluate(() => {
    window.dispatchEvent(new Event('focus'));
  });
  await expect(tab2).toHaveURL(APP_ROUTES.ORDERS);
  await tab2.goto(APP_ROUTES.PROFILE);
  await expect(tab2.getByText(clientB.email, { exact: true }).first()).toBeVisible();
  await expect(tab2.getByText(clientA.email)).toHaveCount(0);
});

test('should preserve valid session during temporary network failure on resume', async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  await registerClient(page.request);
  await page.goto(APP_ROUTES.ORDERS);
  await expect(page).toHaveURL(APP_ROUTES.ORDERS);

  const mePattern = `**${API_BASE_PATH}${AUTH_API_PATHS.ME}`;
  const refreshPattern = `**${API_BASE_PATH}${AUTH_API_PATHS.REFRESH}`;
  await page.route(mePattern, (route) => route.abort('failed'));
  await page.route(refreshPattern, (route) => route.abort('failed'));

  await page.evaluate(() => {
    window.dispatchEvent(new Event('focus'));
  });
  await expect(page).toHaveURL(APP_ROUTES.ORDERS);

  await page.unroute(mePattern);
  await page.unroute(refreshPattern);
  await waitForAuthMeStatus(page, 200);
});

test('should switch tabs cleanly between client and manager roles', async ({ context, page }) => {
  await page.setViewportSize(DESKTOP);
  await registerClient(page.request);
  const tab2 = await context.newPage();
  await tab2.setViewportSize(DESKTOP);

  await page.goto(APP_ROUTES.ORDERS);
  await tab2.goto(APP_ROUTES.ADDRESSES);
  await expect(tab2).toHaveURL(APP_ROUTES.ADDRESSES);

  await confirmSidebarLogout(page);
  await expect(tab2).toHaveURL(/\/auth/);
  await signInWithUi(page, STAND.MANAGER_EMAIL, STAND.MANAGER_PASSWORD);
  await expect(page).toHaveURL(APP_ROUTES.MANAGER_ORDERS);
  await expect(tab2).toHaveURL(APP_ROUTES.MANAGER_ORDERS);
});
