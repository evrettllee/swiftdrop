import { expect, type Page, test } from '@playwright/test';
import { CHAT_TEXTS } from '../../src/features/order-chat/config/texts';
import { CHAT_SENDER_ROLE } from '../../src/shared/api/endpoints/chat';
import { ORDER_STATUS } from '../../src/shared/api/endpoints/order';
import { CHAT_UI_TEXTS } from '../../src/shared/config/chat';
import { createAttachmentBackend, makeSamplePngBuffer, stubChatAttachmentRoutes } from '../support/chat-attachments';
import { chatMessage } from '../support/chat-backend';
import { clientChat, openClientChatOrder, pushChatMessage } from '../support/client/client-chat';
import { LIVE_ORDER_ID } from '../support/live-order';

const DESKTOP = { width: 1440, height: 900 };

async function attachBuffer(page: Page, name: string, mimeType: string, buffer: Buffer): Promise<void> {
  await clientChat.panel(page).locator('input[type="file"]').setInputFiles({ name, mimeType, buffer });
}

test('should validate, preview, remove, reselect, send photo-only/captioned, retry upload/load, and open original lightbox', async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  const { order, chat } = await openClientChatOrder(page);
  const png = await makeSamplePngBuffer(page, 260, 140);
  const attachments = createAttachmentBackend();
  attachments.failLoadOnce.add(1);
  await stubChatAttachmentRoutes(page, LIVE_ORDER_ID, chat, attachments, png);

  await clientChat.button(page).click();
  await expect(clientChat.panel(page).getByRole('button', { name: CHAT_TEXTS.ATTACH_PHOTO })).toBeVisible();

  await clientChat.input(page).fill('Вот наклейка');
  await attachBuffer(page, 'bad.heic', 'image/heic', Buffer.from('00000010ftypheic', 'utf8'));
  await expect(clientChat.panel(page).getByText(CHAT_TEXTS.ERROR_HEIC)).toBeVisible();
  await expect(clientChat.input(page)).toHaveValue('Вот наклейка');

  await attachBuffer(page, 'box-1.png', 'image/png', png);
  await expect(clientChat.panel(page).getByText(/фото выбрано/)).toHaveCount(0);
  await expect(clientChat.panel(page).getByAltText(CHAT_TEXTS.PREVIEW_ALT)).toBeVisible();

  await clientChat.panel(page).getByRole('button', { name: CHAT_TEXTS.removePhotoItem(1) }).click();
  await expect(clientChat.panel(page).getByAltText(CHAT_TEXTS.PREVIEW_ALT)).toHaveCount(0);

  await attachBuffer(page, 'box-1.png', 'image/png', png);
  await expect(clientChat.panel(page).getByAltText(CHAT_TEXTS.PREVIEW_ALT)).toBeVisible();

  attachments.uploadRefusal = { status: 503, message: 'Сервис хранения файлов временно недоступен' };
  await clientChat.panel(page).getByRole('button', { name: CHAT_UI_TEXTS.SEND }).click();
  await expect(clientChat.panel(page).getByText('Сервис хранения файлов временно недоступен')).toBeVisible();
  await expect(clientChat.panel(page).getByAltText(CHAT_TEXTS.PREVIEW_ALT)).toBeVisible();
  await expect(clientChat.input(page)).toHaveValue('Вот наклейка');

  await clientChat.panel(page).getByRole('button', { name: CHAT_UI_TEXTS.SEND }).click();
  await expect(clientChat.panel(page).getByText(CHAT_TEXTS.PHOTO_LOAD_ERROR)).toBeVisible();
  await clientChat.panel(page).getByRole('button', { name: CHAT_TEXTS.RETRY_PHOTO }).click();

  const photoBtn = clientChat.log(page).getByRole('button', { name: CHAT_TEXTS.OPEN_PHOTO }).first();
  await expect(photoBtn).toBeVisible();
  pushChatMessage(order, chat.messages[0]);
  await expect(clientChat.log(page).getByRole('button', { name: CHAT_TEXTS.OPEN_PHOTO })).toHaveCount(1);

  await photoBtn.click();
  const viewer = page.getByRole('dialog', { name: CHAT_TEXTS.OPEN_PHOTO });
  const viewerImg = viewer.getByRole('img', { name: CHAT_TEXTS.PHOTO_ALT });
  await expect(viewerImg).toBeVisible();
  await expect(viewer.getByText(/из/)).toHaveCount(0);
  expect(await viewerImg.evaluate((el) => getComputedStyle(el).objectFit)).toBe('contain');
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);
  await expect(clientChat.panel(page)).toBeVisible();

  await attachBuffer(page, 'only-photo.png', 'image/png', png);
  await clientChat.panel(page).getByRole('button', { name: CHAT_UI_TEXTS.SEND }).click();
  await expect(clientChat.log(page).getByRole('button', { name: CHAT_TEXTS.OPEN_PHOTO })).toHaveCount(2);
});

test('should show Photo in incoming toast when closed and view historical photo in delivered chat', async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  const historical = chatMessage(
    1,
    CHAT_SENDER_ROLE.COURIER,
    '',
    true,
    `/api/orders/${LIVE_ORDER_ID}/messages/1/attachment`,
  );
  const { order, chat } = await openClientChatOrder(page, [historical], ORDER_STATUS.IN_TRANSIT);
  const png = await makeSamplePngBuffer(page, 180, 260);
  await stubChatAttachmentRoutes(page, LIVE_ORDER_ID, chat, createAttachmentBackend(), png);

  pushChatMessage(
    order,
    chatMessage(2, CHAT_SENDER_ROLE.COURIER, '', false, `/api/orders/${LIVE_ORDER_ID}/messages/2/attachment`),
  );
  const toast = page.getByRole('status').filter({ hasText: CHAT_TEXTS.PHOTO_PLACEHOLDER });
  await expect(toast).toContainText(CHAT_TEXTS.PHOTO_PLACEHOLDER);

  chat.canSend = false;
  await page.reload();
  await clientChat.button(page).click();
  await expect(clientChat.panel(page).getByText(CHAT_TEXTS.CLOSED)).toBeVisible();
  await expect(clientChat.panel(page).getByRole('button', { name: CHAT_TEXTS.ATTACH_PHOTO })).toHaveCount(0);
  await clientChat.log(page).getByRole('button', { name: CHAT_TEXTS.OPEN_PHOTO }).first().click();
  await expect(page.getByRole('dialog', { name: CHAT_TEXTS.OPEN_PHOTO })).toBeVisible();
});