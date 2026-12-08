import { expect, type Page, test } from '@playwright/test';
import { SAVED_ADDRESSES_MAX_COUNT } from '../../src/entities/saved-address/config/saved-address';
import { ADDRESSES_TEXTS } from '../../src/pages/addresses/config/texts';
import { FORBIDDEN_TEXTS } from '../../src/pages/forbidden/config/texts';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { chooseAddress } from '../support/client/checkout';
import { buildStubSavedAddress, stubSavedAddressesApi } from '../support/client/saved-addresses';
import { openRoleCabinet } from '../support/collapsible-sidebar';
import { addressName, stubMapbox, TEST_ADDRESSES } from '../support/mapbox';

const CLIENT_ROUTES = APP_ROUTES;

async function openCardMenu(page: Page, cardName: string) {
  const card = page.getByRole('article', { name: cardName });
  await card.getByRole('button', { name: ADDRESSES_TEXTS.menuLabel(cardName) }).click();
  return page.getByRole('menu', { name: ADDRESSES_TEXTS.menuLabel(cardName) });
}

test.beforeEach(async ({ page }) => {
  await stubMapbox(page);
});

test('should support contextual menu actions, editing, default promotion, and delete confirmation', async ({
  page,
}) => {
  await openRoleCabinet(page, ROLE.CLIENT);
  const api = await stubSavedAddressesApi(page, []);

  await page.goto(CLIENT_ROUTES.ADDRESSES);
  await expect(page.getByText(ADDRESSES_TEXTS.EMPTY_TITLE)).toBeVisible();
  await expect(page.getByRole('button', { name: ADDRESSES_TEXTS.ADD_ADDRESS })).toHaveCount(1);

  await page.getByRole('button', { name: ADDRESSES_TEXTS.ADD_ADDRESS }).click();
  const dialog = page.getByRole('dialog', { name: ADDRESSES_TEXTS.CREATE_DIALOG_TITLE });
  await dialog.getByRole('button', { name: 'Дом', exact: true }).click();
  await chooseAddress(
    dialog.getByLabel(ADDRESSES_TEXTS.FIELD_ADDRESS, { exact: true }),
    dialog,
    TEST_ADDRESSES.SVERDLOVA,
  );
  await dialog.getByLabel(ADDRESSES_TEXTS.FIELD_APARTMENT).fill('12');
  await dialog.getByLabel(ADDRESSES_TEXTS.FIELD_IS_DEFAULT).setChecked(true, { force: true });
  await dialog.getByRole('button', { name: ADDRESSES_TEXTS.SAVE }).click();

  await expect(page.getByRole('heading', { level: 2, name: 'Дом' })).toBeVisible();
  await expect(page.getByText(ADDRESSES_TEXTS.DEFAULT_BADGE, { exact: true })).toBeVisible();
  await expect(page.getByText('Сохранено 1 из 20')).toBeVisible();
  await expect(page.getByText(/ранее оформленные заказы/i)).toHaveCount(0);

  await page.getByRole('button', { name: ADDRESSES_TEXTS.ADD_ADDRESS }).click();
  await dialog.getByRole('button', { name: ADDRESSES_TEXTS.OTHER_LABEL, exact: true }).click();
  await dialog.getByLabel(ADDRESSES_TEXTS.FIELD_CUSTOM_LABEL).fill('  Моя студия  ');
  await chooseAddress(
    dialog.getByLabel(ADDRESSES_TEXTS.FIELD_ADDRESS, { exact: true }),
    dialog,
    TEST_ADDRESSES.PRITYTSKOGO,
  );
  await dialog.getByRole('button', { name: ADDRESSES_TEXTS.SAVE }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Моя студия' })).toBeVisible();

  const studioMenu = await openCardMenu(page, 'Моя студия');
  await studioMenu.getByRole('menuitem', { name: ADDRESSES_TEXTS.EDIT_ACTION }).click();
  const editDialog = page.getByRole('dialog', { name: ADDRESSES_TEXTS.EDIT_DIALOG_TITLE });
  await expect(editDialog.getByLabel(ADDRESSES_TEXTS.FIELD_CUSTOM_LABEL)).toHaveValue('Моя студия');
  await editDialog.getByLabel(ADDRESSES_TEXTS.FIELD_CUSTOM_LABEL).fill('Дача у озера');
  await editDialog.getByRole('button', { name: ADDRESSES_TEXTS.SAVE }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Дача у озера' })).toBeVisible();

  const homeMenu = await openCardMenu(page, 'Дом');
  await homeMenu.getByRole('menuitem', { name: ADDRESSES_TEXTS.EDIT_ACTION }).click();
  await editDialog.getByRole('button', { name: 'Дом', exact: true }).click();
  await editDialog.getByLabel(ADDRESSES_TEXTS.FIELD_APARTMENT).fill('');
  await editDialog.getByRole('button', { name: ADDRESSES_TEXTS.SAVE }).click();
  expect(api.patchPayloads.at(-1)).toEqual({ label: null, apartment: null });

  const dachaMenu = await openCardMenu(page, 'Дача у озера');
  await expect(
    dachaMenu.getByRole('menuitem', { name: ADDRESSES_TEXTS.MAKE_DEFAULT_ACTION }),
  ).toBeVisible();
  await dachaMenu.getByRole('menuitem', { name: ADDRESSES_TEXTS.MAKE_DEFAULT_ACTION }).click();

  const dachaCard = page.getByRole('article', { name: 'Дача у озера' });
  await expect(dachaCard.getByText(ADDRESSES_TEXTS.DEFAULT_BADGE, { exact: true })).toBeVisible();
  await expect(page.getByRole('article').first()).toContainText('Дача у озера');

  const defaultMenu = await openCardMenu(page, 'Дача у озера');
  await expect(
    defaultMenu.getByRole('menuitem', { name: ADDRESSES_TEXTS.MAKE_DEFAULT_ACTION }),
  ).toHaveCount(0);
  await expect(
    defaultMenu.getByRole('menuitem', { name: ADDRESSES_TEXTS.EDIT_ACTION }),
  ).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(
    defaultMenu.getByRole('menuitem', { name: ADDRESSES_TEXTS.DELETE_ACTION }),
  ).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(defaultMenu).toHaveCount(0);

  const deleteCancelMenu = await openCardMenu(page, 'Дача у озера');
  await deleteCancelMenu.getByRole('menuitem', { name: ADDRESSES_TEXTS.DELETE_ACTION }).click();
  const deleteDialog = page.getByRole('dialog', { name: ADDRESSES_TEXTS.DELETE_DIALOG_TITLE });
  await deleteDialog.getByRole('button', { name: ADDRESSES_TEXTS.CANCEL }).click();
  expect(api.deleteCalls).toBe(0);

  api.setDeleteErrorOnce(500);
  const deleteRetryMenu = await openCardMenu(page, 'Дача у озера');
  await deleteRetryMenu.getByRole('menuitem', { name: ADDRESSES_TEXTS.DELETE_ACTION }).click();
  await deleteDialog.getByRole('button', { name: ADDRESSES_TEXTS.DELETE_CONFIRM }).click();
  await expect(deleteDialog.getByRole('alert')).toBeVisible();
  await deleteDialog.getByRole('button', { name: ADDRESSES_TEXTS.DELETE_CONFIRM }).click();
  await expect(page.getByText('Сохранено 1 из 20')).toBeVisible();
});

test('should enforce 20-address limit and reconcile 409 conflict safely', async ({ page }) => {
  await openRoleCabinet(page, ROLE.CLIENT);
  const nineteen = Array.from({ length: SAVED_ADDRESSES_MAX_COUNT - 1 }, (_, i) =>
    buildStubSavedAddress(i + 1),
  );
  const api = await stubSavedAddressesApi(page, nineteen);

  await page.goto(CLIENT_ROUTES.ADDRESSES);
  await expect(page.getByText('Сохранено 19 из 20')).toBeVisible();

  api.items.push(buildStubSavedAddress(20));
  api.setNextCreateConflict();
  await page.getByRole('button', { name: ADDRESSES_TEXTS.ADD_ADDRESS }).click();
  const dialog = page.getByRole('dialog', { name: ADDRESSES_TEXTS.CREATE_DIALOG_TITLE });
  await chooseAddress(
    dialog.getByLabel(ADDRESSES_TEXTS.FIELD_ADDRESS, { exact: true }),
    dialog,
    TEST_ADDRESSES.SVERDLOVA,
  );
  await dialog.getByRole('button', { name: ADDRESSES_TEXTS.SAVE }).click();

  await expect(dialog.getByRole('alert')).toContainText('20');
  await dialog.getByRole('button', { name: ADDRESSES_TEXTS.CANCEL }).click();
  await expect(page.getByText(ADDRESSES_TEXTS.LIMIT_TITLE)).toBeVisible();
  await expect(page.getByRole('button', { name: ADDRESSES_TEXTS.ADD_ADDRESS })).toBeDisabled();
});

test('should recover from load error, guard non-clients, and stay responsive on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 844 });
  await openRoleCabinet(page, ROLE.CLIENT);
  const api = await stubSavedAddressesApi(page, [buildStubSavedAddress(1, { isDefault: true })]);
  api.setGetErrorOnce(500);

  await page.goto(CLIENT_ROUTES.ADDRESSES);
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByRole('button', { name: ADDRESSES_TEXTS.RETRY }).click();
  await expect(page.getByRole('article', { name: 'Адрес 1' })).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  expect(addressName(TEST_ADDRESSES.SVERDLOVA)).toContain('Свердлова');

  await openRoleCabinet(page, ROLE.COURIER);
  await page.goto(CLIENT_ROUTES.ADDRESSES);
  await expect(page.getByRole('heading', { name: FORBIDDEN_TEXTS.FORBIDDEN_TITLE })).toBeVisible();
  await expect(page.getByText(FORBIDDEN_TEXTS.FORBIDDEN_HINT)).toBeVisible();
  await expect(page.getByRole('button', { name: ADDRESSES_TEXTS.ADD_ADDRESS })).toHaveCount(0);
});
