import './setup-storage-env';
import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { StorageObjectNotFoundError } from '@/integrations/storage/errors/storage.error';
import { StorageService } from '@/integrations/storage/services/storage.service';
import type { SentChatMessage } from '@/modules/chat/types/chat.types';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import {
  findStoredMessageRow,
  getChatAttachmentById,
  uploadChatAttachment,
  uploadChatAttachments,
} from '@test/support/chat-attachments';
import { createSolidPng, createSolidWebp } from '@test/support/chat-images';
import {
  assignCourier,
  countOrderMessages,
  getChatHistory,
  placeConfirmedOrder,
} from '@test/support/chat';
import { type Cookies, setOrderStatus } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';

describe('Chat PNG/WebP formats, photo-only retrieval & RustFS race rollback (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let storage: StorageService;
  let clientCookies: Cookies;
  let courierCookies: Cookies;
  let orderId: number;
  const getRoute = jest.fn();
  const createdKeys: string[] = [];

  beforeAll(async () => {
    app = await createTestApp([{ token: OsrmService, useValue: { getRoute } }]);
    db = app.get<Database>(DRIZZLE);
    storage = app.get(StorageService);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    ({ cookies: clientCookies } = await registerUser(app));
    orderId = await placeConfirmedOrder(app, db, clientCookies);
    ({ cookies: courierCookies } = await assignCourier(app, db, orderId));
  });

  afterAll(async () => {
    await Promise.all(createdKeys.map((k) => storage.deleteObjectSafely(k, 'after_all')));
    await app.close();
  });

  it('should persist photo-only PNG/WebP messages and keep retrieval active after delivery', async () => {
    const pngRes = await uploadChatAttachment(
      app,
      courierCookies,
      orderId,
      await createSolidPng(10, 10),
      'c.png',
    ).expect(HttpStatus.CREATED);
    const webpRes = await uploadChatAttachment(
      app,
      clientCookies,
      orderId,
      await createSolidWebp(14, 10),
      'w.webp',
      '   ',
    ).expect(HttpStatus.CREATED);

    const pngMsg = (pngRes.body as SentChatMessage).message;
    const webpMsg = (webpRes.body as SentChatMessage).message;
    const pngRow = await findStoredMessageRow(db, pngMsg.messageId);
    const webpRow = await findStoredMessageRow(db, webpMsg.messageId);
    expect(pngRow.content).toBeNull();
    createdKeys.push(pngRow.attachments[0].objectKey, webpRow.attachments[0].objectKey);

    const batchRes = await uploadChatAttachments(
      app,
      clientCookies,
      orderId,
      [
        { buffer: await createSolidPng(8, 8), filename: '1.png' },
        { buffer: await createSolidWebp(10, 8), filename: '2.webp' },
        { buffer: await createSolidPng(12, 8), filename: '3.png' },
        { buffer: await createSolidWebp(14, 8), filename: '4.webp' },
        { buffer: await createSolidPng(16, 8), filename: '5.png' },
      ],
      '  Пять фото заказа  ',
    ).expect(HttpStatus.CREATED);
    const batchMsg = (batchRes.body as SentChatMessage).message;
    expect(batchMsg.attachments).toHaveLength(5);
    expect(batchMsg.content).toBe('Пять фото заказа');
    const batchRow = await findStoredMessageRow(db, batchMsg.messageId);
    createdKeys.push(...batchRow.attachments.map((item) => item.objectKey));

    await setOrderStatus(db, orderId, ORDER_STATUS.DELIVERED);
    const history = await getChatHistory(app, clientCookies, orderId).expect(HttpStatus.OK);
    expect(history.body.items).toHaveLength(3);
    await getChatAttachmentById(
      app,
      clientCookies,
      orderId,
      pngMsg.messageId,
      pngMsg.attachments[0].attachmentId,
    ).expect(HttpStatus.OK);
    await getChatAttachmentById(
      app,
      courierCookies,
      orderId,
      batchMsg.messageId,
      batchMsg.attachments[4].attachmentId,
    ).expect(HttpStatus.OK);
  });

  it('should delete RustFS object when DB persistence aborts after concurrent order closure', async () => {
    const spy = jest.spyOn(storage, 'uploadStream');
    const orig = storage.uploadStream.bind(storage);
    spy.mockImplementationOnce(async (input) => {
      const meta = await orig(input);
      createdKeys.push(meta.key);
      await setOrderStatus(db, orderId, ORDER_STATUS.DELIVERED);
      return meta;
    });

    await uploadChatAttachment(
      app,
      clientCookies,
      orderId,
      await createSolidPng(8, 8),
      'race.png',
    ).expect(HttpStatus.CONFLICT);
    expect(await countOrderMessages(db, orderId)).toBe(0);
    await expect(storage.headObject(createdKeys[createdKeys.length - 1])).rejects.toBeInstanceOf(
      StorageObjectNotFoundError,
    );
    spy.mockRestore();
  });
});
