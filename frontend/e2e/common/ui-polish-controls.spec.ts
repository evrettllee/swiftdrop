import { expect, test } from '@playwright/test';
import { PRICING_API_PATHS } from '../../src/features/estimate-price/config/estimate';
import { ORDER_REVIEW_TEXTS } from '../../src/features/order-review/config/texts';
import { PACKAGE_TEXTS } from '../../src/features/package-form/config/texts';
import { LANDING_TEXTS } from '../../src/pages/landing/config/texts';
import { ORDERS_TEXTS } from '../../src/pages/orders/config/texts';
import { NEW_TICKET_TEXTS } from '../../src/pages/support/config/new-ticket';
import { ROUTE_POINT, ROUTE_POINT_LABELS } from '../../src/shared/config/route-point';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { stubAuthorSupport } from '../support/author-support';
import { makeSamplePngBuffer } from '../support/chat-attachments';
import { chooseAddress, fillPackage, TEST_PACKAGE } from '../support/client/checkout';
import { stubMyOrders } from '../support/client/my-orders';
import { myOrders } from '../support/client/my-orders-fixtures';
import { stubMapbox, TEST_ADDRESSES } from '../support/mapbox';
import { stubSession } from '../support/stub-session';

test('should match unrated filter and period control dimensions and align order card rate button', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const orders = myOrders();
  const rated = orders.find((item) => item.status === 'delivered' && item.orderId !== 48201);
  if (rated !== undefined) rated.hasReview = true;
  await stubMyOrders(page, orders);
  await page.goto(APP_ROUTES.ORDERS);

  const unrated = page.getByRole('button', { name: ORDERS_TEXTS.UNRATED_FILTER, exact: true });
  const period = page.getByRole('button', { name: /^Период:/ });
  const [unratedBox, periodBox] = await Promise.all([unrated.boundingBox(), period.boundingBox()]);
  expect(Math.abs((unratedBox?.height ?? 0) - (periodBox?.height ?? 0))).toBeLessThanOrEqual(1);

  const unratedFont = await unrated.evaluate((el) => getComputedStyle(el).fontSize);
  const periodFont = await period.evaluate((el) => getComputedStyle(el).fontSize);
  expect(unratedFont).toBe(periodFont);

  await unrated.click();
  await expect(unrated).toHaveAttribute('aria-pressed', 'true');
  await unrated.click();
  await expect(unrated).toHaveAttribute('aria-pressed', 'false');

  const rateButton = page
    .locator('article')
    .filter({ hasText: '№48201' })
    .getByRole('button', { name: ORDER_REVIEW_TEXTS.RATE_ACTION });
  const cardBox = await page.locator('article').filter({ hasText: '№48201' }).boundingBox();
  const rateBox = await rateButton.boundingBox();
  expect(
    (cardBox?.x ?? 0) + (cardBox?.width ?? 0) - ((rateBox?.x ?? 0) + (rateBox?.width ?? 0)),
  ).toBeLessThan(24);
  await expect(page.getByText(ORDER_REVIEW_TEXTS.RATED_BADGE).first()).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  const mobileRateBox = await rateButton.boundingBox();
  const mobileCardBox = await page.locator('article').filter({ hasText: '№48201' }).boundingBox();
  expect((mobileCardBox?.width ?? 0) - (mobileRateBox?.width ?? 0)).toBeLessThan(40);
});

test('should support drop zone keyboard and drag-and-drop photo selection in new ticket dialog', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await stubAuthorSupport(page);
  await page.goto(APP_ROUTES.SUPPORT);
  await page.getByRole('button', { name: 'Новое обращение' }).click();
  const dlg = page.getByRole('dialog', { name: 'Новое обращение' });
  const dropZone = dlg.getByRole('button', { name: /выберите файлы/i });
  await expect(dropZone).toBeVisible();
  await expect(dropZone).toContainText(NEW_TICKET_TEXTS.DROP_ZONE_LIMITS);

  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    dropZone.focus().then(() => page.keyboard.press('Enter')),
  ]);
  const png = await makeSamplePngBuffer(page, 120, 120);
  await chooser.setFiles({ name: 'picked.png', mimeType: 'image/png', buffer: png });
  await expect(dlg.getByRole('button', { name: 'Предпросмотр фото' })).toBeVisible();

  await dlg.getByRole('button', { name: 'Убрать фото' }).click();
  await expect(dropZone).toBeVisible();

  const dataTransfer = await page.evaluateHandle(async () => {
    const dt = new DataTransfer();
    const bytes = Uint8Array.from(
      atob(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      ),
      (c) => c.charCodeAt(0),
    );
    dt.items.add(new File([bytes], 'dragged.png', { type: 'image/png' }));
    return dt;
  });
  await dropZone.dispatchEvent('dragenter', { dataTransfer });
  await dropZone.dispatchEvent('dragover', { dataTransfer });
  await expect(dropZone).toHaveClass(/border-accent/);
  await dropZone.dispatchEvent('dragleave', { dataTransfer });
  await expect(dropZone).not.toHaveClass(/bg-selected/);
  await dropZone.dispatchEvent('dragenter', { dataTransfer });
  await dropZone.dispatchEvent('drop', { dataTransfer });
  await expect(dlg.getByRole('button', { name: 'Предпросмотр фото' })).toBeVisible();
});

test('should toggle fragile tile across surface, with keyboard, and recalculate price', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await stubMapbox(page);
  const fragileValues: boolean[] = [];
  page.on('request', (req) => {
    if (req.url().includes(PRICING_API_PATHS.ESTIMATES) && req.method() === 'POST') {
      const body = req.postDataJSON() as { package?: { isFragile?: boolean } } | null;
      if (typeof body?.package?.isFragile === 'boolean') fragileValues.push(body.package.isFragile);
    }
  });
  await page.goto(APP_ROUTES.HOME);
  const calc = page.getByRole('region', { name: LANDING_TEXTS.CALC_TITLE });
  await chooseAddress(
    calc.getByRole('combobox', { name: ROUTE_POINT_LABELS[ROUTE_POINT.PICKUP], exact: true }),
    calc,
    TEST_ADDRESSES.SVERDLOVA,
  );
  await chooseAddress(
    calc.getByRole('combobox', { name: ROUTE_POINT_LABELS[ROUTE_POINT.DELIVERY], exact: true }),
    calc,
    TEST_ADDRESSES.PRITYTSKOGO,
  );
  await fillPackage(calc, { ...TEST_PACKAGE, isFragile: false });
  const checkbox = calc.getByRole('checkbox', { name: PACKAGE_TEXTS.FRAGILE });
  await expect(checkbox).not.toBeChecked();
  await calc.getByText(PACKAGE_TEXTS.FRAGILE_DESCRIPTION).click();
  await expect(checkbox).toBeChecked();
  await expect.poll(() => fragileValues.includes(true)).toBe(true);
  await checkbox.focus();
  await page.keyboard.press('Space');
  await expect(checkbox).not.toBeChecked();
  await expect.poll(() => fragileValues.at(-1)).toBe(false);
});

test('should render borderless desktop sign-in with divider and handle responsive widths', async ({
  page,
}) => {
  await stubMapbox(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(APP_ROUTES.HOME);
  const header = page.locator('header');
  const signIn = header.getByRole('link', { name: 'Войти', exact: true });
  await expect(signIn).toBeVisible();
  expect(await signIn.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('0px');
  await expect(header.getByRole('link', { name: 'Регистрация', exact: true })).toBeVisible();
  for (const width of [1023, 1024, 1025, 1440, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
    ).toBe(true);
  }
  await stubSession(page, ROLE.CLIENT);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(APP_ROUTES.HOME);
  await expect(header.getByRole('link', { name: 'Профиль' })).toBeVisible();
});
