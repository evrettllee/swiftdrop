import { expect, type Page, test } from '@playwright/test';
import { DIALOG_TEXTS } from '../../src/pages/manager/support/config/dialog-texts';
import { stubSupport, SUPPORT_PATH } from '../support/manager/manager-support';

const CLIENT_AVATAR_URL = '/api/manager/support/tickets/91/author/avatar?v=10';
const COURIER_AVATAR_URL = '/api/manager/support/tickets/92/author/avatar?v=20';
const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" fill="#1d4ed8"/><circle cx="120" cy="96" r="44" fill="#dbeafe"/></svg>';

async function openSupportWithAvatars(page: Page) {
  const stub = await stubSupport(page);
  stub.tickets = stub.tickets.map((ticket) => {
    if (ticket.id === 91) {
      return { ...ticket, author: { ...ticket.author, avatarUrl: CLIENT_AVATAR_URL } };
    }
    if (ticket.id === 92) {
      return { ...ticket, author: { ...ticket.author, avatarUrl: COURIER_AVATAR_URL } };
    }
    return ticket;
  });
  let profileRequests = 0;
  await page.route('**/api/profile**', (r) => {
    profileRequests += 1;
    return r.abort();
  });
  await page.route(`**${CLIENT_AVATAR_URL}`, (r) =>
    r.fulfill({ contentType: 'image/svg+xml', body: SVG }),
  );
  await page.route(`**${COURIER_AVATAR_URL}`, (r) =>
    r.fulfill({ contentType: 'image/svg+xml', body: SVG }),
  );
  await page.goto(`${SUPPORT_PATH}?ticket=91`);
  return { stub, getProfileRequests: () => profileRequests };
}

test('should open client and courier author quick views, keep draft and switch safely', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { getProfileRequests } = await openSupportWithAvatars(page);
  const panel = page.getByRole('region', { name: DIALOG_TEXTS.LABEL });
  const input = panel.getByRole('textbox');
  await input.fill('Черновик ответа');

  await panel.getByRole('button', { name: 'Клиент: Анна Кравец' }).click();
  const clientView = page.getByRole('dialog', { name: 'Клиент: Анна Кравец' });
  await expect(clientView).toBeVisible();
  await expect(clientView.getByRole('link', { name: DIALOG_TEXTS.CALL })).toBeVisible();
  await expect(clientView.getByRole('button', { name: /чат/i })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(clientView).toHaveCount(0);
  await expect(input).toHaveValue('Черновик ответа');

  await page
    .getByRole('button', { name: /Алина Гордей/ })
    .first()
    .click();
  const courierTrigger = panel.getByRole('button', { name: /^Курьер:/ });
  await expect(courierTrigger).toBeVisible();
  await courierTrigger.click();
  const courierView = page.getByRole('dialog', { name: /^Курьер:/ });
  await expect(courierView).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(courierView).toHaveCount(0);
  expect(getProfileRequests()).toBe(0);
});

test('should open mobile bottom sheet quick view in support screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openSupportWithAvatars(page);

  await page.getByRole('button', { name: 'Клиент: Анна Кравец' }).click();
  const sheet = page.getByRole('dialog', { name: 'Клиент' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText('Анна Кравец')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
});
