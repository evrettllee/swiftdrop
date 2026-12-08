import { expect, test } from '@playwright/test';
import { ADDRESS_SORT_LABELS, ADDRESSES_TEXTS } from '../../src/pages/addresses/config/texts';
import { ADDRESS_SORT } from '../../src/pages/addresses/model/address-sort';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { buildStubSavedAddress, stubSavedAddressesApi } from '../support/client/saved-addresses';
import { openRoleCabinet } from '../support/collapsible-sidebar';
import { stubMapbox } from '../support/mapbox';

test.beforeEach(async ({ page }) => {
  await stubMapbox(page);
});

test('should sort addresses on frontend with default pinned first and full-width vertical list', async ({
  page,
}) => {
  await openRoleCabinet(page, ROLE.CLIENT);
  await stubSavedAddressesApi(page, [
    buildStubSavedAddress(1, {
      label: 'Работа',
      isDefault: true,
      updatedAt: '2026-10-01T10:00:00.000Z',
    }),
    buildStubSavedAddress(2, {
      label: 'Аптека',
      updatedAt: '2026-11-10T10:00:00.000Z',
    }),
    buildStubSavedAddress(3, {
      label: 'Якорь',
      updatedAt: '2026-12-01T10:00:00.000Z',
    }),
    buildStubSavedAddress(4, {
      label: 'Учёба',
      updatedAt: '2026-11-02T10:00:00.000Z',
    }),
  ]);

  await page.goto(APP_ROUTES.ADDRESSES);
  const cards = page.getByRole('article');
  await expect(cards).toHaveCount(4);

  const sortSelect = page.getByLabel(ADDRESSES_TEXTS.SORT_LABEL);
  await expect(sortSelect).toHaveValue(ADDRESS_SORT.RECENT);
  await expect(cards.nth(0)).toContainText('Работа');
  await expect(cards.nth(1)).toContainText('Якорь');
  await expect(cards.nth(2)).toContainText('Аптека');
  await expect(cards.nth(3)).toContainText('Учёба');

  await sortSelect.selectOption(ADDRESS_SORT.NAME_ASC);
  await expect(cards.nth(0)).toContainText('Работа');
  await expect(cards.nth(1)).toContainText('Аптека');
  await expect(cards.nth(2)).toContainText('Учёба');
  await expect(cards.nth(3)).toContainText('Якорь');

  await sortSelect.selectOption(ADDRESS_SORT.NAME_DESC);
  await expect(cards.nth(0)).toContainText('Работа');
  await expect(cards.nth(1)).toContainText('Якорь');
  await expect(cards.nth(2)).toContainText('Учёба');
  await expect(cards.nth(3)).toContainText('Аптека');

  await sortSelect.selectOption(ADDRESS_SORT.OLDEST);
  await expect(cards.nth(0)).toContainText('Работа');
  await expect(cards.nth(1)).toContainText('Учёба');
  await expect(cards.nth(2)).toContainText('Аптека');
  await expect(cards.nth(3)).toContainText('Якорь');
  await expect(sortSelect.locator(`option[value="${ADDRESS_SORT.RECENT}"]`)).toHaveText(
    ADDRESS_SORT_LABELS[ADDRESS_SORT.RECENT],
  );

  const boxes = await Promise.all([0, 1, 2, 3].map((index) => cards.nth(index).boundingBox()));
  expect(boxes.every((box) => box !== null)).toBe(true);
  if (boxes[0] && boxes[1] && boxes[2] && boxes[3]) {
    expect(boxes[0].width).toBe(boxes[1].width);
    expect(boxes[0].y).toBeLessThan(boxes[1].y);
    expect(boxes[1].y).toBeLessThan(boxes[2].y);
    expect(boxes[2].y).toBeLessThan(boxes[3].y);
  }
});
