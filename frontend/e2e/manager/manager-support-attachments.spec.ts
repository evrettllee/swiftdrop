import { expect, type Page, test } from '@playwright/test';
import { SOCKET_EVENTS } from '../../src/shared/realtime/socket-events';
import { makeSamplePngBuffer } from '../support/chat-attachments';
import { fromFixedNow } from '../support/clock';
import { stubSupport, SUPPORT_PATH } from '../support/manager/manager-support';
import { makeSupportAttachments } from '../support/support-attachments';

function replyField(page: Page) {
  return page.getByRole('textbox', { name: 'Ответ клиенту' });
}

test('should display photo queue previews, send photo replies, receive live author photos, and view closed photos', async ({
  page,
}) => {
  const stub = await stubSupport(page);
  stub.tickets[0].lastMessage = { text: '', attachmentCount: 3, fromStaff: false };
  stub.tickets[1].lastMessage = { text: 'Стою у двери', attachmentCount: 2, fromStaff: false };

  await page.goto(SUPPORT_PATH);
  const png = await makeSamplePngBuffer(page, 200, 150);

  await expect(page.getByText('3 фото')).toBeVisible();
  await expect(page.getByText('2 фото · Стою у двери')).toBeVisible();

  await page.goto(`${SUPPORT_PATH}?ticket=91`);
  const log = page.getByRole('log', { name: 'Переписка' });
  const fileInput = page.locator('input[type="file"]');

  await fileInput.setInputFiles([
    { name: 'm1.png', mimeType: 'image/png', buffer: png },
    { name: 'm2.png', mimeType: 'image/png', buffer: png },
  ]);
  await expect(page.getByRole('button', { name: 'Добавить фото' })).toBeVisible();
  await fileInput.setInputFiles([{ name: 'm3.png', mimeType: 'image/png', buffer: png }]);
  await expect(page.getByRole('button', { name: 'Добавить фото' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Отправить' }).click();
  await expect(log.getByRole('button', { name: 'Открыть фото 1 из 3' })).toBeVisible();

  const incoming = makeSupportAttachments(
    stub.attachments,
    '/api/manager/support/tickets/91/attachments',
    2,
    png,
  );
  stub.socket.push(SOCKET_EVENTS.SUPPORT_MESSAGE, {
    ticketId: 91,
    message: {
      id: 777,
      text: 'Вот фото входа',
      createdAt: fromFixedNow(0).toISOString(),
      fromStaff: false,
      authorName: 'Анна Кравец',
      isRead: false,
      attachments: incoming,
    },
  });
  await expect(log.getByText('Вот фото входа')).toBeVisible();
  await expect(log.getByRole('button', { name: 'Открыть фото 1 из 2' })).toBeVisible();

  await log.getByRole('button', { name: 'Открыть фото 1 из 2' }).click();
  const viewer = page.getByRole('dialog', { name: 'Открыть фото' });
  await expect(viewer.getByText('1 из 2')).toBeVisible();
  await viewer.getByRole('button', { name: 'Закрыть' }).click();

  stub.sendFailure = {
    status: 413,
    body: { message: 'Размер изображения не должен превышать 5 МБ' },
  };
  await fileInput.setInputFiles([{ name: 'fail.png', mimeType: 'image/png', buffer: png }]);
  await replyField(page).fill('Не сбросится');
  await page.getByRole('button', { name: 'Отправить' }).click();
  await expect(page.getByText('Размер изображения не должен превышать 5 МБ')).toBeVisible();
  await expect(replyField(page)).toHaveValue('Не сбросится');

  stub.messages.set(93, [
    {
      id: 800,
      text: 'Скрин чека',
      createdAt: fromFixedNow(-35 * 60_000).toISOString(),
      fromStaff: false,
      authorName: 'Наталья Савчук',
      isRead: true,
      attachments: makeSupportAttachments(
        stub.attachments,
        '/api/manager/support/tickets/93/attachments',
        1,
        png,
      ),
    },
  ]);
  await page.goto(`${SUPPORT_PATH}?ticket=93`);
  await expect(log.getByText('Скрин чека')).toBeVisible();
  await expect(log.getByRole('button', { name: 'Открыть фото', exact: true })).toBeVisible();
  await expect(replyField(page)).toHaveCount(0);
});
