import { expect, test } from '@playwright/test';
import { PROFILE_API_PATHS } from '../../src/pages/profile/api/profile-api';
import { PROFILE_TEXTS } from '../../src/pages/profile/config/texts';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { expectNoOverflow, openRoleCabinet } from '../support/collapsible-sidebar';
import { buildStubProfile } from '../support/stub-session';

test('should edit personal profile data, fill responsive width, and sync updated name to sidebar', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openRoleCabinet(page, ROLE.CLIENT);
  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.ROOT}`, (route) => {
    if (route.request().method() === 'PATCH') {
      const body = route.request().postDataJSON() as Record<string, string>;
      return route.fulfill({
        json: buildStubProfile(ROLE.CLIENT, {
          firstName: body.firstName ?? 'Анна',
          lastName: body.lastName ?? 'Тестова',
          phone: '+375291234567',
        }),
      });
    }
    return route.fulfill({ json: buildStubProfile(ROLE.CLIENT) });
  });

  await page.goto(APP_ROUTES.PROFILE);
  const contentBox = await page.locator('main > div').first().boundingBox();
  expect(contentBox?.width ?? 0).toBeGreaterThan(800);

  await page.getByLabel(PROFILE_TEXTS.LABEL_FIRST_NAME).fill('Мария');
  await page.getByLabel(PROFILE_TEXTS.LABEL_PHONE).fill('+375 29 123-45-67');
  const desktopSaveButton = page.getByRole('button', { name: PROFILE_TEXTS.SAVE_CHANGES });
  const desktopFormBox = await desktopSaveButton.locator('xpath=ancestor::form[1]').boundingBox();
  const desktopSaveBox = await desktopSaveButton.boundingBox();
  expect(
    Math.abs(
      (desktopFormBox?.x ?? 0) +
        (desktopFormBox?.width ?? 0) -
        ((desktopSaveBox?.x ?? 0) + (desktopSaveBox?.width ?? 0)),
    ),
  ).toBeLessThanOrEqual(2);
  await desktopSaveButton.click();

  await expect(page.getByText(PROFILE_TEXTS.PERSONAL_SAVED_TITLE)).toBeVisible();
  await expect(
    page.locator('aside').getByRole('link', { name: 'Профиль: Мария Тестова' }),
  ).toBeVisible();
});

test('should adapt mobile layout cleanly and open logout dialog from profile button', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 844 });
  await openRoleCabinet(page, ROLE.COURIER);
  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.ROOT}`, (route) =>
    route.fulfill({ json: buildStubProfile(ROLE.COURIER, { avatarUrl: null }) }),
  );

  await page.goto(APP_ROUTES.COURIER_PROFILE);
  await expect(page.locator('main img')).toHaveCount(0);
  await expect(page.locator('main').getByText('АТ', { exact: true }).first()).toBeVisible();
  await expectNoOverflow(page, 375);

  const mobileSaveButton = page.getByRole('button', { name: PROFILE_TEXTS.SAVE_CHANGES });
  const mobileFormBox = await mobileSaveButton.locator('xpath=ancestor::form[1]').boundingBox();
  const mobileSaveBox = await mobileSaveButton.boundingBox();
  expect(Math.abs((mobileFormBox?.width ?? 0) - (mobileSaveBox?.width ?? 0))).toBeLessThanOrEqual(
    2,
  );

  await page.getByRole('button', { name: PROFILE_TEXTS.SIGN_OUT }).click();
  await expect(page.getByRole('dialog', { name: 'Выйти из аккаунта?' })).toBeVisible();
});
