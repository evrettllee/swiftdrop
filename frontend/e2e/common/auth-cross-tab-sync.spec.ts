import { expect, test } from '@playwright/test';
import { AUTH_API_PATHS } from '../../src/shared/api/endpoints/auth';
import {
  API_BASE_PATH,
  CSRF_HEADER_NAME,
  CSRF_HEADER_VALUE,
} from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { registerClient } from '../support/client/client';
import {
  confirmSidebarLogout,
  signInWithUi,
  trackAuthRequests,
  waitForAuthMeStatus,
} from '../support/cross-tab-auth';

const DESKTOP = { width: 1440, height: 900 };

test('should synchronize ordinary logout across three shared tabs without duplicate requests', async ({
  context,
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  const client = await registerClient(page.request);
  const tab2 = await context.newPage();
  const tab3 = await context.newPage();
  await tab2.setViewportSize(DESKTOP);
  await tab3.setViewportSize(DESKTOP);

  const counts1 = await trackAuthRequests(page);
  const counts2 = await trackAuthRequests(tab2);
  const counts3 = await trackAuthRequests(tab3);

  await page.goto(APP_ROUTES.ORDERS);
  await tab2.goto(APP_ROUTES.PROFILE);
  await tab3.goto(APP_ROUTES.SETTINGS);
  await expect(tab2.getByText(client.email, { exact: true }).first()).toBeVisible();

  await confirmSidebarLogout(page);
  await expect(tab2).toHaveURL(/\/auth/);
  await expect(tab3).toHaveURL(/\/auth/);
  await expect(tab2.getByText(client.email)).toHaveCount(0);

  expect(counts1.getLogoutCount()).toBe(1);
  expect(counts2.getLogoutCount()).toBe(0);
  expect(counts3.getLogoutCount()).toBe(0);
  expect(counts2.getRefreshCount()).toBe(0);
  expect(counts3.getRefreshCount()).toBe(0);
});

test('should isolate client data across tabs when switching accounts', async ({
  browser,
  context,
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  const clientA = await registerClient(page.request);
  await page.goto(APP_ROUTES.ORDERS);
  const otherContext = await browser.newContext({ baseURL: new URL(page.url()).origin });
  const clientB = await registerClient(otherContext.request);
  await otherContext.close();

  const tab2 = await context.newPage();
  await tab2.setViewportSize(DESKTOP);
  await tab2.goto(APP_ROUTES.PROFILE);
  await expect(tab2.getByText(clientA.email, { exact: true }).first()).toBeVisible();

  await confirmSidebarLogout(page);
  await expect(tab2).toHaveURL(/\/auth/);
  await signInWithUi(page, clientB.email, clientB.password);
  await expect(page).toHaveURL(APP_ROUTES.ORDERS);
  await expect(tab2).toHaveURL(APP_ROUTES.ORDERS);

  await tab2.goto(APP_ROUTES.PROFILE);
  await expect(tab2.getByText(clientB.email, { exact: true }).first()).toBeVisible();
  await expect(tab2.getByText(clientA.email)).toHaveCount(0);
});

test('should keep independent browser context signed in and refreshable after logout elsewhere', async ({
  browser,
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  const client = await registerClient(page.request);
  await page.goto(APP_ROUTES.ORDERS);
  await expect(page).toHaveURL(APP_ROUTES.ORDERS);

  const secondContext = await browser.newContext({ baseURL: new URL(page.url()).origin });
  try {
    const secondPage = await secondContext.newPage();
    await secondPage.setViewportSize(DESKTOP);
    await signInWithUi(secondPage, client.email, client.password);
    await expect(secondPage).toHaveURL(APP_ROUTES.ORDERS);

    await confirmSidebarLogout(page);
    await waitForAuthMeStatus(page, 401);
    await waitForAuthMeStatus(secondPage, 200);

    const refresh = await secondPage.request.post(`${API_BASE_PATH}${AUTH_API_PATHS.REFRESH}`, {
      headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE },
    });
    expect(refresh.ok()).toBe(true);
  } finally {
    await secondContext.close();
  }
});

test('should not restore logged-out session when refresh overlaps logout while independent device survives', async ({
  browser,
  context,
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  const client = await registerClient(page.request);
  await page.goto(APP_ROUTES.ORDERS);
  const secondOrigin = new URL(page.url()).origin;

  const device2 = await browser.newContext({ baseURL: secondOrigin });
  try {
    const device2Page = await device2.newPage();
    await device2Page.setViewportSize(DESKTOP);
    await signInWithUi(device2Page, client.email, client.password);
    await expect(device2Page).toHaveURL(APP_ROUTES.ORDERS);

    const tab2 = await context.newPage();
    await tab2.setViewportSize(DESKTOP);
    await tab2.goto(APP_ROUTES.PROFILE);
    await expect(tab2.getByText(client.email, { exact: true }).first()).toBeVisible();
    const tab2Counts = await trackAuthRequests(tab2);

    await confirmSidebarLogout(page);
    await expect(tab2).toHaveURL(/\/auth/);
    await waitForAuthMeStatus(tab2, 401);
    await waitForAuthMeStatus(device2Page, 200);
    expect(tab2Counts.getRefreshCount()).toBe(0);
  } finally {
    await device2.close();
  }
});
