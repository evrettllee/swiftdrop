import { expect, type Page, test } from '@playwright/test';
import { CHAT_TEXTS } from '../../src/features/order-chat/config/texts';
import { COURIER_CHAT_TEXTS } from '../../src/pages/courier-work/config/texts';
import { CHAT_SENDER_ROLE } from '../../src/shared/api/endpoints/chat';
import { ORDER_STATUS } from '../../src/shared/api/endpoints/order';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { createAttachmentBackend, stubChatAttachmentRoutes } from '../support/chat-attachments';
import { type ChatAttachmentBody, chatMessage } from '../support/chat-backend';
import { clientChat, openClientChatOrder } from '../support/client/client-chat';
import { CHAT_ORDER_ID, stubCourierChat } from '../support/courier/courier-chat';
import { LIVE_ORDER_ID } from '../support/live-order';

async function solidPngBuffer(page: Page, fillStyle: string): Promise<Buffer> {
  const base64 = await page.evaluate((color) => {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    if (ctx && color !== 'transparent') {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 160, 160);
    }
    return canvas.toDataURL('image/png').split(',')[1] ?? '';
  }, fillStyle);

  return Buffer.from(base64, 'base64');
}

function fiveAttachments(orderId: number, messageId: number): ChatAttachmentBody[] {
  return Array.from({ length: 5 }, (_, index) => ({
    attachmentId: messageId * 10 + index + 1,
    url: `/api/orders/${orderId}/messages/${messageId}/attachments/${index}`,
    mimeType: 'image/png',
    sizeBytes: 1200,
    width: 160,
    height: 160,
  }));
}

test('should render subtle 1px border separation on single and 5-photo attachments in courier chat', async ({
  page,
}) => {
  await page.goto('about:blank');
  const whitePng = await solidPngBuffer(page, '#ffffff');
  const stub = await stubCourierChat(page, ORDER_STATUS.IN_TRANSIT);
  const attachments = createAttachmentBackend();
  stub.chat.messages = [
    chatMessage(1, CHAT_SENDER_ROLE.COURIER, '', false, null, fiveAttachments(CHAT_ORDER_ID, 1)),
    chatMessage(
      2,
      CHAT_SENDER_ROLE.CLIENT,
      '',
      true,
      `/api/orders/${CHAT_ORDER_ID}/messages/2/attachment`,
    ),
  ];
  await stubChatAttachmentRoutes(page, CHAT_ORDER_ID, stub.chat, attachments, whitePng);

  await page.goto(APP_ROUTES.COURIER_WORK);
  await page.getByRole('button', { name: COURIER_CHAT_TEXTS.CHAT_LABEL }).click();

  const firstThumb = page.getByRole('button', { name: CHAT_TEXTS.openPhotoItem(1, 5) });
  await expect(firstThumb).toBeVisible();
  const frameBorder = await firstThumb.evaluate(
    (btn) => getComputedStyle(btn.parentElement!).borderTopWidth,
  );
  expect(frameBorder).toBe('1px');

  await firstThumb.click();
  const viewer = page.getByRole('dialog', { name: CHAT_TEXTS.OPEN_PHOTO });
  await expect(viewer.getByText('1 из 5')).toBeVisible();
  await expect(viewer.locator('img')).toHaveCSS('border-top-width', '0px');
});

test('should render 1px border separation on single and 5-photo attachments in client chat', async ({
  page,
}) => {
  await page.goto('about:blank');
  const darkPng = await solidPngBuffer(page, '#000000');
  const { chat } = await openClientChatOrder(
    page,
    [
      chatMessage(1, CHAT_SENDER_ROLE.CLIENT, '', false, null, fiveAttachments(LIVE_ORDER_ID, 1)),
      chatMessage(
        2,
        CHAT_SENDER_ROLE.COURIER,
        '',
        true,
        `/api/orders/${LIVE_ORDER_ID}/messages/2/attachment`,
      ),
    ],
    ORDER_STATUS.IN_TRANSIT,
  );
  const attachments = createAttachmentBackend();
  await stubChatAttachmentRoutes(page, LIVE_ORDER_ID, chat, attachments, darkPng);

  await clientChat.button(page).click();

  const singlePhoto = page.getByRole('button', { name: CHAT_TEXTS.OPEN_PHOTO, exact: true });
  await expect(singlePhoto).toBeVisible();
  const frameBorder = await singlePhoto.evaluate(
    (btn) => getComputedStyle(btn.parentElement!).borderTopWidth,
  );
  expect(frameBorder).toBe('1px');
});
