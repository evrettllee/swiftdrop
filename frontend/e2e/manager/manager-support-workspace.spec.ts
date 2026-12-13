import { expect, type Page, test } from '@playwright/test';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { AUTH_API_PATHS } from '../../src/shared/api/endpoints/auth';
import { ROLE } from '../../src/shared/session/auth-user';
import { makeSamplePngBuffer } from '../support/chat-attachments';
import { stubSupport, SUPPORT_PATH } from '../support/manager/manager-support';
import { expectNoOverflow } from '../support/set-password';

function separator(page: Page) {
  return page.getByRole('separator', { name: 'Ширина списка обращений' });
}

test('should clear selection across incompatible filters and empty results while keeping sort, direct links and errors', async ({
  page,
}) => {
  const stub = await stubSupport(page);
  await page.goto(`${SUPPORT_PATH}?ticket=91`);
  await expect(page.getByRole('region', { name: 'Обращение' })).toBeVisible();

  await page.getByRole('tab', { name: /Закрытые/ }).click();
  await expect(page).toHaveURL(/view=closed/);
  await expect(page).not.toHaveURL(/ticket=/);
  await expect(page.getByRole('region', { name: 'Обращение' })).toHaveCount(0);

  await page.getByRole('tab', { name: /Без ответа/ }).click();
  await page.getByRole('button', { name: /Анна Кравец/ }).click();
  await expect(page).toHaveURL(/ticket=91/);

  await page.getByRole('button', { name: 'Курьеры' }).click();
  await expect(page).toHaveURL(/role=courier/);
  await expect(page).not.toHaveURL(/ticket=/);

  await page.getByRole('button', { name: 'Все' }).click();
  await page.getByRole('button', { name: /Анна Кравец/ }).click();
  await page.getByRole('combobox', { name: 'Сортировка' }).selectOption('lastMessageAt:desc');
  await expect(page).toHaveURL(/ticket=91/);

  await page.getByRole('searchbox', { name: 'Поиск обращений' }).fill('неизвестно');
  await expect(page.getByRole('heading', { name: 'Ничего не найдено' })).toBeVisible();
  await expect(page.getByText('Нет выбранного обращения')).toBeVisible();
  await expect(page.getByText('Выберите обращение')).toHaveCount(0);
  await expect(page).not.toHaveURL(/ticket=/);

  await page.goto(`${SUPPORT_PATH}?ticket=93`);
  await expect(page.getByRole('region', { name: 'Обращение' })).toBeVisible();
  expect(stub.tickets.length).toBeGreaterThan(0);
});

test('should keep drafts and photos isolated across filter closes and viewport changes and clear on sign-out', async ({
  page,
}) => {
  await stubSupport(page);
  await page.goto(`${SUPPORT_PATH}?ticket=91`);
  const png = await makeSamplePngBuffer(page, 120, 90);
  const reply = page.getByRole('textbox', { name: 'Ответ клиенту' });
  await reply.fill('Черновик 91');
  await page
    .locator('input[type="file"]')
    .setInputFiles([{ name: 'p1.png', mimeType: 'image/png', buffer: png }]);
  await expect(page.getByRole('button', { name: /Предпросмотр фото 1/ })).toBeVisible();

  await page.getByRole('tab', { name: /Закрытые/ }).click();
  await expect(page).not.toHaveURL(/ticket=/);
  await page.getByRole('tab', { name: /Без ответа/ }).click();

  await page.getByRole('button', { name: /Алина Гордей/ }).click();
  await expect(page.getByRole('textbox', { name: 'Ответ курьеру' })).toHaveValue('');
  await expect(page.getByRole('button', { name: /Предпросмотр фото/ })).toHaveCount(0);

  await page.getByRole('button', { name: /Анна Кравец/ }).click();
  await expect(reply).toHaveValue('Черновик 91');
  await expect(page.getByRole('button', { name: /Предпросмотр фото 1/ })).toBeVisible();

  await page.setViewportSize({ width: 375, height: 844 });
  await expect(reply).toHaveValue('Черновик 91');
  await expect(page.getByRole('button', { name: /Предпросмотр фото 1/ })).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(reply).toHaveValue('Черновик 91');

  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.LOGOUT}`, (route) =>
    route.fulfill({ status: 204, body: '' }),
  );
  await page.locator('aside').getByRole('button', { name: 'Выйти' }).click();
  const logoutDialog = page.getByRole('dialog', { name: 'Выйти из аккаунта?' });
  await logoutDialog.getByRole('button', { name: 'Выйти', exact: true }).click();
  await expect(page).toHaveURL(/\/auth/);
  await stubSupport(page);
  await page.goto(`${SUPPORT_PATH}?ticket=91`);
  await expect(reply).toHaveValue('');
  await expect(page.getByRole('button', { name: /Предпросмотр фото/ })).toHaveCount(0);
});

test('should resize queue via drag, keyboard and reset, persist per manager, and clamp without losing preference', async ({
  page,
}) => {
  let userId = 990007;
  await stubSupport(page);
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.ME}`, (route) =>
    route.fulfill({
      json: {
        userId,
        firstName: 'Ольга',
        lastName: 'Морозова',
        email: 'manager@swiftdrop.test',
        phone: null,
        role: ROLE.MANAGER,
        emailVerified: true,
        avatarUrl: null,
      },
    }),
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${SUPPORT_PATH}?ticket=91`);

  const sep = separator(page);
  await expect(sep).toHaveAttribute('aria-valuenow', '400');
  const closeOutline = await page
    .getByRole('button', { name: 'Закрыть обращение' })
    .evaluate((el) => getComputedStyle(el).borderTopWidth);
  expect(closeOutline).toBe('1px');

  await sep.focus();
  await page.keyboard.press('Home');
  await expect(sep).toHaveAttribute('aria-valuenow', '320');
  const tabsFit = await page
    .getByRole('tablist', { name: 'Обращения' })
    .evaluate((el) => el.scrollWidth <= el.clientWidth);
  expect(tabsFit).toBe(true);

  await page.keyboard.press('End');
  await expect(sep).toHaveAttribute('aria-valuenow', '560');

  await page.keyboard.press('Enter');
  await expect(sep).toHaveAttribute('aria-valuenow', '400');

  const box = await sep.boundingBox();
  if (box === null) throw new Error('Missing support separator');
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 120, cy);
  await page.mouse.up();
  await expect(sep).toHaveAttribute('aria-valuenow', '520');

  await page.reload();
  await expect(separator(page)).toHaveAttribute('aria-valuenow', '520');

  await page.setViewportSize({ width: 1024, height: 768 });
  await expectNoOverflow(page);
  const clampedVal = Number(await separator(page).getAttribute('aria-valuenow'));
  expect(clampedVal).toBeLessThan(520);

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(separator(page)).toHaveAttribute('aria-valuenow', '520');

  userId = 990008;
  await page.reload();
  await expect(separator(page)).toHaveAttribute('aria-valuenow', '400');
});
