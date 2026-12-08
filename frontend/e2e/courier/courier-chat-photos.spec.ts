import { expect, type Page, test } from '@playwright/test';
import { CHAT_TEXTS } from '../../src/features/order-chat/config/texts';
import { COURIER_CHAT_TEXTS } from '../../src/pages/courier-work/config/texts';
import { CHAT_SENDER_ROLE } from '../../src/shared/api/endpoints/chat';
import { ORDER_STATUS } from '../../src/shared/api/endpoints/order';
import { CHAT_UI_TEXTS } from '../../src/shared/config/chat';
import { SOCKET_EVENTS } from '../../src/shared/realtime/socket-events';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { createAttachmentBackend, makeSamplePngBuffer, stubChatAttachmentRoutes } from '../support/chat-attachments';
import { chatMessage } from '../support/chat-backend';
import { CHAT_ORDER_ID, stubCourierChat } from '../support/courier/courier-chat';

const MOBILE = { width: 375, height: 844 };

function courierChat(page: Page) {
  const name = COURIER_CHAT_TEXTS.CHAT_LABEL;
  return page.getByRole('dialog', { name }).or(page.getByRole('region', { name, exact: true }));
}

test('should upload and view multi-photo messages on mobile courier chat preserving scroll lock and accessible names', async ({
  page,
}) => {
  await page.setViewportSize(MOBILE);
  const stub = await stubCourierChat(page, ORDER_STATUS.IN_TRANSIT);
  const png = await makeSamplePngBuffer(page, 220, 160);
  const attachments = createAttachmentBackend();
  await stubChatAttachmentRoutes(page, CHAT_ORDER_ID, stub.chat, attachments, png);

  await page.goto(APP_ROUTES.COURIER_WORK);
  await page.getByRole('button', { name: COURIER_CHAT_TEXTS.CHAT_LABEL }).click();

  const panel = courierChat(page);
  await panel.locator('input[type="file"]').setInputFiles([
    { name: 'door-1.png', mimeType: 'image/png', buffer: png },
    { name: 'door-2.png', mimeType: 'image/png', buffer: png },
  ]);
  await panel.getByRole('textbox').fill('Оставил у второго подъезда');

  for (const button of await panel.getByRole('button').all()) {
    await expect(button).toHaveAccessibleName(/\S/);
  }

  await panel.getByRole('button', { name: CHAT_UI_TEXTS.SEND }).click();
  await expect(panel.getByRole('button', { name: CHAT_TEXTS.openPhotoItem(1, 2) })).toBeVisible();
  expect(attachments.uploadedCount).toBe(1);
  expect(attachments.lastUploadFileCount).toBe(2);

  stub.socket.push(SOCKET_EVENTS.MESSAGE_NEW, {
    orderId: CHAT_ORDER_ID,
    message: chatMessage(3, CHAT_SENDER_ROLE.CLIENT, '', false, `/api/orders/${CHAT_ORDER_ID}/messages/3/attachment`),
  });
  await expect(panel.getByRole('button', { name: CHAT_TEXTS.OPEN_PHOTO, exact: true })).toBeVisible();

  await panel.getByRole('button', { name: CHAT_TEXTS.openPhotoItem(1, 2) }).click();
  const viewer = page.getByRole('dialog', { name: CHAT_TEXTS.OPEN_PHOTO });
  await expect(viewer.getByText('1 из 2')).toBeVisible();
  await viewer.getByRole('button', { name: 'Следующее фото' }).click();
  await expect(viewer.getByText('2 из 2')).toBeVisible();
  await viewer.getByRole('button', { name: CHAT_TEXTS.CLOSE_VIEW }).click();
  await expect(viewer).toHaveCount(0);
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden');
});