import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import { ORDER_DRAFT_STORAGE_KEY } from '../../src/features/order-draft/config/order-draft';
import { CHECKOUT_TEXTS } from '../../src/pages/checkout/config/texts';
import { AUTH_API_PATHS } from '../../src/shared/api/endpoints/auth';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { registerClient } from '../support/client/client';
import { confirmSidebarLogout, signInWithUi } from '../support/cross-tab-auth';
import { stubMapbox, TEST_ADDRESSES } from '../support/mapbox';

const RECIPIENT_A = { name: 'Алиса Тестова', phone: '+375291112233' };
const { SVERDLOVA, PRITYTSKOGO } = TEST_ADDRESSES;
const DRAFT_A = {
  state: {
    route: {
      pickup: {
        point: { latitude: SVERDLOVA.latitude, longitude: SVERDLOVA.longitude },
        text: 'улица Свердлова, 13а, Минск',
        parts: { city: 'Минск', street: 'улица Свердлова', house: '13а' },
      },
      delivery: {
        point: { latitude: PRITYTSKOGO.latitude, longitude: PRITYTSKOGO.longitude },
        text: 'проспект Притыцкого, 83, Минск',
        parts: { city: 'Минск', street: 'проспект Притыцкого', house: '83' },
      },
    },
    package: { weightKg: '1.5', lengthCm: '20', widthCm: '15', heightCm: '10', isFragile: 'false' },
    apartments: { pickup: '12', delivery: '34' },
    recipient: RECIPIENT_A,
    pendingCheckout: true,
    ownerId: null as number | null,
  },
  version: 0,
};

async function readUserId(request: APIRequestContext): Promise<number> {
  const response = await request.get(`${API_BASE_PATH}${AUTH_API_PATHS.ME}`);
  expect(response.ok()).toBe(true);
  const body: { userId: number } = await response.json();
  return body.userId;
}

async function seedDraft(page: Page, ownerId: number | null): Promise<void> {
  const payload = JSON.stringify({ ...DRAFT_A, state: { ...DRAFT_A.state, ownerId } });
  await page.evaluate(([key, value]) => sessionStorage.setItem(key, value), [
    ORDER_DRAFT_STORAGE_KEY,
    payload,
  ] as const);
}

async function readStoredDraft(page: Page): Promise<string | null> {
  return page.evaluate((key) => sessionStorage.getItem(key), ORDER_DRAFT_STORAGE_KEY);
}

async function expectClientBOrderNew(
  page: Page,
  clientB: { firstName: string; lastName: string },
  userAId: number,
): Promise<void> {
  await page.goto(APP_ROUTES.ORDER_NEW);
  const recipient = page.getByLabel(CHECKOUT_TEXTS.RECIPIENT_NAME, { exact: true });
  await expect(recipient).not.toHaveValue(RECIPIENT_A.name);
  await expect(recipient).toHaveValue(`${clientB.firstName} ${clientB.lastName}`);
  const raw = await readStoredDraft(page);
  if (raw === null) return;
  const { state }: { state?: Record<string, unknown> } = JSON.parse(raw);
  expect(state?.ownerId).not.toBe(userAId);
  expect(state?.route).toBeNull();
  expect(state?.recipient).toBeNull();
  expect(state?.package).toBeNull();
  expect(state?.apartments).toBeNull();
}

test('should keep anonymous draft on login and preserve it on reload for the same user', async ({
  page,
}) => {
  await stubMapbox(page);
  await page.goto(APP_ROUTES.HOME);
  await seedDraft(page, null);
  await registerClient(page.request);
  const userId = await readUserId(page.request);
  await page.goto(APP_ROUTES.ORDER_NEW);
  const recipientInput = page.getByLabel(CHECKOUT_TEXTS.RECIPIENT_NAME, { exact: true });
  await expect(recipientInput).toHaveValue(RECIPIENT_A.name);
  await expect(page.getByText(CHECKOUT_TEXTS.RECIPIENT_PRIVACY_NOTICE)).toBeVisible();
  await page.reload();
  await expect(recipientInput).toHaveValue(RECIPIENT_A.name);
  const parsed: { state?: { ownerId?: number | null } } = JSON.parse(
    (await readStoredDraft(page)) ?? '{}',
  );
  expect(parsed.state?.ownerId).toBe(userId);
});

test('should clear user A draft on logout and never show it to user B', async ({
  page,
  request,
}) => {
  await stubMapbox(page);
  await registerClient(page.request);
  const userAId = await readUserId(page.request);
  await page.goto(APP_ROUTES.ORDERS);
  await expect(page.locator('aside')).toBeVisible();
  await seedDraft(page, userAId);
  await page.goto(APP_ROUTES.ORDER_NEW);
  await expect(page.getByLabel(CHECKOUT_TEXTS.RECIPIENT_NAME, { exact: true })).toHaveValue(
    RECIPIENT_A.name,
  );
  await confirmSidebarLogout(page);
  expect(await readStoredDraft(page)).toBeNull();
  const clientB = await registerClient(request);
  await seedDraft(page, userAId);
  await signInWithUi(page, clientB.email, clientB.password);
  await expect(page).toHaveURL(APP_ROUTES.ORDERS);
  await expectClientBOrderNew(page, clientB, userAId);
});

test('should clear draft when another tab replaces the signed-in account', async ({
  context,
  request,
}) => {
  const tabA = await context.newPage();
  await stubMapbox(tabA);
  await registerClient(tabA.request);
  const userAId = await readUserId(tabA.request);
  await tabA.goto(APP_ROUTES.ORDERS);
  await expect(tabA.locator('aside')).toBeVisible();
  await seedDraft(tabA, userAId);
  await tabA.goto(APP_ROUTES.ORDER_NEW);
  await expect(tabA.getByLabel(CHECKOUT_TEXTS.RECIPIENT_NAME, { exact: true })).toHaveValue(
    RECIPIENT_A.name,
  );
  const clientB = await registerClient(request);
  const tabB = await context.newPage();
  await stubMapbox(tabB);
  await tabB.goto(APP_ROUTES.ORDERS);
  await expect(tabB.locator('aside')).toBeVisible();
  await confirmSidebarLogout(tabB);
  await expect.poll(() => readStoredDraft(tabA)).toBeNull();
  await signInWithUi(tabB, clientB.email, clientB.password);
  await expect(tabB).toHaveURL(APP_ROUTES.ORDERS);
  await expect(tabA).toHaveURL(APP_ROUTES.ORDERS);
  await expectClientBOrderNew(tabA, clientB, userAId);
});
