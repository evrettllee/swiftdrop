import { expect, test } from '@playwright/test';
import { CHAT_TEXTS } from '../../src/features/order-chat/config/texts';
import { CHAT_UI_TEXTS } from '../../src/shared/config/chat';
import { createAttachmentBackend, makeSamplePngBuffer, stubChatAttachmentRoutes } from '../support/chat-attachments';
import { clientChat, openClientChatOrder } from '../support/client/client-chat';
import { LIVE_ORDER_ID } from '../support/live-order';

const DESKTOP = { width: 1440, height: 900 };

function makeFiles(buffer: Buffer, names: string[]) {
  return names.map((name) => ({ name, mimeType: 'image/png', buffer }));
}

test('should support 1-5 photo selection, add-photo preview tile, unsent preview viewer, overflow protection, grid retry, and gallery viewer', async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  const { chat } = await openClientChatOrder(page);
  const png = await makeSamplePngBuffer(page, 260, 180);
  const attachments = createAttachmentBackend();
  attachments.failAttachmentOnce.add(102);
  await stubChatAttachmentRoutes(page, LIVE_ORDER_ID, chat, attachments, png);

  await clientChat.button(page).click();
  const panel = clientChat.panel(page);
  const addTile = panel.getByRole('button', { name: CHAT_TEXTS.ADD_PHOTO });
  const fileInput = panel.locator('input[type="file"]');
  await clientChat.input(page).fill('Все стороны коробки');

  await expect(addTile).toHaveCount(0);
  await fileInput.setInputFiles(makeFiles(png, ['1.png', '2.png', '3.png']));
  await expect(addTile).toBeVisible();

  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), addTile.click()]);
  await chooser.setFiles(makeFiles(png, ['4.png']));
  await expect(panel.getByAltText(CHAT_TEXTS.PREVIEW_ALT)).toHaveCount(4);
  await expect(addTile).toBeVisible();

  await fileInput.setInputFiles(makeFiles(png, ['5.png']));
  await expect(panel.getByAltText(CHAT_TEXTS.PREVIEW_ALT)).toHaveCount(5);
  await expect(addTile).toHaveCount(0);

  await fileInput.setInputFiles(makeFiles(png, ['6.png']));
  await expect(panel.getByText(CHAT_TEXTS.ERROR_TOO_MANY_FILES)).toBeVisible();
  await expect(panel.getByAltText(CHAT_TEXTS.PREVIEW_ALT)).toHaveCount(5);

  await panel.getByRole('button', { name: CHAT_TEXTS.removePhotoItem(5) }).click();
  await expect(addTile).toBeVisible();
  await panel.getByRole('button', { name: CHAT_TEXTS.removePhotoItem(4) }).click();
  await expect(panel.getByAltText(CHAT_TEXTS.PREVIEW_ALT)).toHaveCount(3);

  await panel.getByRole('button', { name: CHAT_TEXTS.openPreviewItem(2, 3) }).click();
  const previewViewer = page.getByRole('dialog', { name: CHAT_TEXTS.PREVIEW_ALT });
  await expect(previewViewer.getByText('2 из 3')).toBeVisible();
  await previewViewer.getByRole('button', { name: 'Следующее фото' }).click();
  await expect(previewViewer.getByText('3 из 3')).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(previewViewer.getByText('2 из 3')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(previewViewer).toHaveCount(0);

  await expect(panel.getByAltText(CHAT_TEXTS.PREVIEW_ALT)).toHaveCount(3);
  await expect(clientChat.input(page)).toHaveValue('Все стороны коробки');

  await panel.getByRole('button', { name: CHAT_UI_TEXTS.SEND }).click();
  expect(attachments.lastUploadFileCount).toBe(3);

  await expect(panel.getByRole('button', { name: CHAT_TEXTS.RETRY_PHOTO })).toHaveCount(1);
  await expect(clientChat.log(page).getByRole('button', { name: /Открыть фото \d+ из 3/ })).toHaveCount(2);
  await panel.getByRole('button', { name: CHAT_TEXTS.RETRY_PHOTO }).click();
  await expect(clientChat.log(page).getByRole('button', { name: /Открыть фото \d+ из 3/ })).toHaveCount(3);

  await clientChat.log(page).getByRole('button', { name: CHAT_TEXTS.openPhotoItem(2, 3) }).click();
  const sentViewer = page.getByRole('dialog', { name: CHAT_TEXTS.OPEN_PHOTO });
  await expect(sentViewer.getByText('2 из 3')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(sentViewer.getByText('3 из 3')).toBeVisible();
  await sentViewer.getByRole('button', { name: CHAT_TEXTS.CLOSE_VIEW }).click();
  await expect(sentViewer).toHaveCount(0);
});