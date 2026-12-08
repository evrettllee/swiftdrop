import { expect, test } from '@playwright/test';
import { ADDRESSES_TEXTS } from '../../src/pages/addresses/config/texts';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { GEOCODING_BASE_URL, GEOCODING_PATHS } from '../../src/shared/api/endpoints/geocoding/geocoding-params';
import { stubSavedAddressesApi } from '../support/client/saved-addresses';
import { openRoleCabinet } from '../support/collapsible-sidebar';

function buildManyFeatures(count: number) {
  return Array.from({ length: count }, (_, idx) => ({
    type: 'Feature',
    properties: {
      mapbox_id: `e2e.many.${idx + 1}`,
      name: `улица Свердлова ${10 + idx}`,
      place_formatted: 'Минск, Беларусь',
      coordinates: { latitude: 53.89 + idx * 0.001, longitude: 27.54 + idx * 0.001 },
      context: {
        address: { address_number: String(10 + idx), street_name: 'улица Свердлова' },
        street: { name: 'улица Свердлова' },
        place: { name: 'Минск' },
      },
    },
  }));
}

async function stubLongMapboxSuggestions(page: import('@playwright/test').Page): Promise<void> {
  await page.route(`${GEOCODING_BASE_URL}${GEOCODING_PATHS.FORWARD}**`, (route) =>
    route.fulfill({
      status: 200,
      headers: { 'Access-Control-Allow-Origin': '*' },
      contentType: 'application/json',
      body: JSON.stringify({ type: 'FeatureCollection', features: buildManyFeatures(8) }),
    }),
  );
}

test('should position suggestions clear of dialog buttons, keep Escape scoped, and scroll internally on desktop', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openRoleCabinet(page, ROLE.CLIENT);
  await stubLongMapboxSuggestions(page);
  const api = await stubSavedAddressesApi(page, []);

  await page.goto(APP_ROUTES.ADDRESSES);
  await page.getByRole('button', { name: ADDRESSES_TEXTS.ADD_ADDRESS }).click();

  const dialog = page.getByRole('dialog', { name: ADDRESSES_TEXTS.CREATE_DIALOG_TITLE });
  const input = dialog.getByRole('combobox', { name: ADDRESSES_TEXTS.FIELD_ADDRESS, exact: true });
  await input.fill('Свердлова');

  const listbox = dialog.getByRole('listbox', { name: ADDRESSES_TEXTS.FIELD_ADDRESS });
  await expect(listbox).toBeVisible();

  const listBox = await listbox.boundingBox();
  const cancelBox = await dialog.getByRole('button', { name: ADDRESSES_TEXTS.CANCEL }).boundingBox();
  const saveBox = await dialog.getByRole('button', { name: ADDRESSES_TEXTS.SAVE }).boundingBox();
  expect(listBox).not.toBeNull();
  expect(cancelBox).not.toBeNull();
  expect(saveBox).not.toBeNull();
  expect(listBox!.y + listBox!.height).toBeLessThan(Math.min(cancelBox!.y, saveBox!.y));

  await input.press('ArrowDown');
  await expect(input).toHaveAttribute('aria-activedescendant', /-0$/);
  await input.press('ArrowUp');
  await expect(input).toHaveAttribute('aria-activedescendant', /-7$/);

  await input.press('Escape');
  await expect(listbox).toBeHidden();
  await expect(dialog).toBeVisible();

  await input.press('ArrowDown');
  await expect(listbox).toBeVisible();
  await input.press('Enter');
  await expect(listbox).toBeHidden();
  await expect(dialog).toBeVisible();
  expect(api.createCalls).toBe(0);

  await input.fill('Свердлова 11');
  await expect(listbox).toBeVisible();
  await dialog.getByRole('button', { name: ADDRESSES_TEXTS.CANCEL }).click();
  await expect(dialog).toBeHidden();
});

test('should keep mobile bottom sheet actions unobstructed and avoid horizontal overflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 844 });
  await openRoleCabinet(page, ROLE.CLIENT);
  await stubLongMapboxSuggestions(page);
  await stubSavedAddressesApi(page, []);

  await page.goto(APP_ROUTES.ADDRESSES);
  await page.getByRole('button', { name: ADDRESSES_TEXTS.ADD_ADDRESS }).click();

  const sheet = page.getByRole('dialog', { name: ADDRESSES_TEXTS.CREATE_DIALOG_TITLE });
  const input = sheet.getByRole('combobox', { name: ADDRESSES_TEXTS.FIELD_ADDRESS, exact: true });
  await input.fill('Свердлова');

  const listbox = sheet.getByRole('listbox', { name: ADDRESSES_TEXTS.FIELD_ADDRESS });
  await expect(listbox).toBeVisible();

  const box = await listbox.boundingBox();
  const saveBox = await sheet.getByRole('button', { name: ADDRESSES_TEXTS.SAVE }).boundingBox();
  expect(box).not.toBeNull();
  expect(saveBox).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(8);
  expect(box!.x + box!.width).toBeLessThanOrEqual(367);
  expect(box!.y + box!.height).toBeLessThan(saveBox!.y);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await sheet.getByRole('button', { name: ADDRESSES_TEXTS.CANCEL }).click();
});
