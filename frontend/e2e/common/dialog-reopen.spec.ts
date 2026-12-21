import { expect, test } from '@playwright/test';
import { stubZones, ZONES_PATH } from '../support/manager/manager-zones';

test('should keep reopened nested dialog open when a stale native close event arrives', async ({
  page,
}) => {
  await stubZones(page);
  await page.goto(ZONES_PATH);
  await page.getByRole('link', { name: 'Изменить зону Минск, центр' }).click();

  const editorDialog = page.getByRole('dialog', { name: 'Изменить зону «Минск, центр»' });
  await expect(editorDialog).toBeVisible();
  await editorDialog.getByRole('textbox', { name: 'Название' }).fill('Центр обновлён');

  const editorCloseBtn = editorDialog.getByRole('button', { name: 'Закрыть' });
  await editorCloseBtn.click();
  const discardDialog = page.getByRole('dialog', { name: 'Отменить изменения?' });
  await expect(discardDialog).toBeVisible();

  await page.mouse.click(5, 5);
  await expect(discardDialog).toBeHidden();
  await expect(editorCloseBtn).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(discardDialog).toBeVisible();

  await discardDialog.evaluate((dialog) => {
    dialog.dispatchEvent(new Event('close'));
  });
  await expect(discardDialog).toBeVisible();
  await expect(editorDialog).toBeVisible();
});
