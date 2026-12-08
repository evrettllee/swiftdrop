import { expect, test } from '@playwright/test';
import { ORDER_REVIEW_TEXTS } from '../../src/features/order-review/config/texts';
import { PROFILE_TEXTS } from '../../src/pages/profile/config/texts';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { stubMyOrders } from '../support/client/my-orders';
import { myOrders } from '../support/client/my-orders-fixtures';

test.use({ viewport: { width: 375, height: 844 } });

test('should keep mobile profile support and logout unobstructed when review prompt is visible', async ({
  page,
}) => {
  await stubMyOrders(page, myOrders());
  await page.goto(APP_ROUTES.PROFILE);

  const prompt = page.getByRole('complementary', {
    name: ORDER_REVIEW_TEXTS.promptTitle('№48201'),
  });
  await expect(prompt).toBeVisible();

  const logoutButton = page.getByRole('button', { name: PROFILE_TEXTS.SIGN_OUT });
  await logoutButton.scrollIntoViewIfNeeded();
  await logoutButton.click();
  const logoutDialog = page.getByRole('dialog', { name: 'Выйти из аккаунта?' });
  await expect(logoutDialog).toBeVisible();
  await logoutDialog.getByRole('button', { name: 'Отмена' }).click();

  await page.getByRole('link', { name: 'Поддержка' }).click();
  await expect(page).toHaveURL(APP_ROUTES.SUPPORT);
});

test('should keep review dialog and persistent dismissal working from mobile prompt', async ({
  page,
}) => {
  await stubMyOrders(page, myOrders());
  await page.goto(APP_ROUTES.PROFILE);

  const prompt = page.getByRole('complementary', {
    name: ORDER_REVIEW_TEXTS.promptTitle('№48201'),
  });
  await prompt.getByRole('button', { name: ORDER_REVIEW_TEXTS.RATE_ACTION }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  await prompt.getByRole('button', { name: ORDER_REVIEW_TEXTS.PROMPT_DISMISS }).click();
  await expect(prompt).toHaveCount(0);
  await page.reload();
  await expect(prompt).toHaveCount(0);
});
