import { expect, test } from '@playwright/test';
import { stubCouriersMap } from '../support/manager/manager-map';

const AVATAR_URL = '/api/manager/couriers/3/avatar?v=500';
const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" fill="#1d4ed8"/><circle cx="120" cy="96" r="44" fill="#dbeafe"/></svg>';

test('should open enlarged courier photo from manager map card without blocking map close', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const stub = await stubCouriersMap(page);
  const first = stub.items[0];
  stub.items = [{ ...first, avatarUrl: AVATAR_URL }, ...stub.items.slice(1)];
  await page.route(`**${AVATAR_URL}`, (r) =>
    r.fulfill({ contentType: 'image/svg+xml', body: SVG }),
  );
  await page.goto('/manager/map');

  await page.getByRole('radio', { name: 'Список' }).click();
  await page
    .getByRole('listitem')
    .filter({ hasText: first.name })
    .getByRole('button', { name: 'На карте' })
    .click();
  const photoButton = page.getByRole('button', { name: `Открыть фотографию: ${first.name}` });
  await expect(photoButton).toBeVisible();
  await photoButton.click();

  const viewer = page.getByRole('dialog', { name: first.name, exact: true });
  await expect(viewer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);
  await expect(photoButton).toBeVisible();
});
