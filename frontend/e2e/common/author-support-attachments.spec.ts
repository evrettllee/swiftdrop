import { expect, type Page, test } from '@playwright/test';
import { SOCKET_EVENTS } from '../../src/shared/realtime/socket-events';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { makeSamplePngBuffer } from '../support/chat-attachments';
import { stubAuthorSupport } from '../support/author-support';
import { field, log } from '../support/author-support-fixtures';
import { makeSupportAttachments } from '../support/support-attachments';

function ticketDialog(page: Page) {
  return page.getByRole('dialog', { name: 'Новое обращение' });
}

test('should attach up to 3 photos in new ticket, preview unsent, and exchange photos in thread', async ({
  page,
}) => {
  const stub = await stubAuthorSupport(page);
  await page.goto(APP_ROUTES.SUPPORT);
  const png = await makeSamplePngBuffer(page, 200, 150);

  await page.getByRole('button', { name: 'Новое обращение' }).click();
  const dlg = ticketDialog(page);
  const fileInput = dlg.locator('input[type="file"]');

  await fileInput.setInputFiles([
    { name: 'one.png', mimeType: 'image/png', buffer: png },
    { name: 'two.png', mimeType: 'image/png', buffer: png },
  ]);
  await expect(dlg.getByRole('button', { name: 'Добавить фото' })).toBeVisible();

  await dlg.getByRole('button', { name: 'Предпросмотр фото 1 из 2' }).click();
  const preview = page.getByRole('dialog', { name: 'Выбранное фото к сообщению' });
  await expect(preview).toBeVisible();
  await preview.getByRole('button', { name: 'Закрыть' }).click();

  await fileInput.setInputFiles([
    { name: 'extra-1.png', mimeType: 'image/png', buffer: png },
    { name: 'extra-2.png', mimeType: 'image/png', buffer: png },
  ]);
  await expect(dlg.getByText('Можно прикрепить не более 3 фотографий')).toBeVisible();

  await fileInput.setInputFiles([{ name: 'three.png', mimeType: 'image/png', buffer: png }]);
  await expect(dlg.getByRole('button', { name: 'Добавить фото' })).toHaveCount(0);
  await dlg.getByRole('button', { name: 'Убрать фото 2' }).click();
  await expect(dlg.getByRole('button', { name: 'Добавить фото' })).toBeVisible();
  await fileInput.setInputFiles([{ name: 'three-again.png', mimeType: 'image/png', buffer: png }]);

  await dlg.getByRole('button', { name: 'Отправить' }).click();
  await expect(page).toHaveURL('/support/201');
  await expect(log(page).getByRole('button', { name: 'Открыть фото 1 из 3' })).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles([{ name: 'only.png', mimeType: 'image/png', buffer: png }]);
  await page.getByRole('button', { name: 'Отправить' }).click();
  await expect(log(page).getByRole('button', { name: 'Открыть фото', exact: true })).toBeVisible();

  const liveAttachments = makeSupportAttachments(stub.attachments, '/api/support/tickets/201/attachments', 2, png);
  stub.socket.push(SOCKET_EVENTS.SUPPORT_MESSAGE, {
    ticketId: 201,
    message: {
      id: 700,
      text: '',
      createdAt: new Date().toISOString(),
      fromStaff: true,
      authorName: 'Ольга, поддержка',
      isRead: false,
      attachments: liveAttachments,
    },
  });
  await expect(log(page).getByRole('button', { name: 'Открыть фото 1 из 2' })).toBeVisible();

  await log(page).getByRole('button', { name: 'Открыть фото 1 из 2' }).click();
  const viewer = page.getByRole('dialog', { name: 'Открыть фото' });
  await expect(viewer.getByText('1 из 2')).toBeVisible();
  await viewer.getByRole('button', { name: 'Следующее фото' }).click();
  await expect(viewer.getByText('2 из 2')).toBeVisible();
  await viewer.getByRole('button', { name: 'Закрыть' }).click();

  stub.sendFailure = {
    status: 503,
    json: { message: 'Сервис хранения файлов временно недоступен' },
  };
  await page.locator('input[type="file"]').setInputFiles([{ name: 'fail.png', mimeType: 'image/png', buffer: png }]);
  await field(page).fill('Черновик сохранится');
  await page.getByRole('button', { name: 'Отправить' }).click();
  await expect(page.getByText('Сервис хранения файлов временно недоступен')).toBeVisible();
  await expect(field(page)).toHaveValue('Черновик сохранится');
  await expect(page.getByRole('button', { name: 'Предпросмотр фото' })).toBeVisible();
});

test('should keep closed thread photos visible and allow courier photo creation', async ({
  page,
}) => {
  const stub = await stubAuthorSupport(page, ROLE.COURIER);
  await page.goto(APP_ROUTES.COURIER_SUPPORT);
  const png = await makeSamplePngBuffer(page, 180, 120);

  stub.messages.set(93, [
    {
      id: 50,
      text: '',
      createdAt: new Date().toISOString(),
      fromStaff: false,
      authorName: 'Алина Гордей',
      isRead: true,
      attachments: makeSupportAttachments(stub.attachments, '/api/support/tickets/93/attachments', 1, png),
    },
  ]);

  await page.goto(`${APP_ROUTES.COURIER_SUPPORT}?new=1`);
  const dlg = ticketDialog(page);
  await dlg.locator('input[type="file"]').setInputFiles([
    { name: 'bad.heic', mimeType: 'image/heic', buffer: Buffer.from([0, 0, 0, 16, 102, 116, 121, 112, 104, 101, 105, 99]) },
  ]);
  await expect(dlg.getByText(/Формат HEIC/)).toBeVisible();

  await dlg.locator('input[type="file"]').setInputFiles([{ name: 'c.png', mimeType: 'image/png', buffer: png }]);
  await dlg.getByRole('textbox', { name: 'Сообщение' }).fill('Фото с доставки');
  await dlg.getByRole('button', { name: 'Отправить' }).click();
  await expect(page).toHaveURL('/courier/support/201');
  await expect(log(page).getByText('Фото с доставки')).toBeVisible();

  await page.goto(`${APP_ROUTES.COURIER_SUPPORT}/93`);
  await expect(log(page).getByRole('button', { name: 'Открыть фото', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Сообщение' })).toHaveCount(0);
});
