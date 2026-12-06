import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import {
  STORAGE_ERROR_CODE,
  STORAGE_MIME_TYPE,
} from '@/integrations/storage/constants/storage.constants';
import { StorageGateway } from '@/integrations/storage/contracts/storage.gateway';
import { StorageUnavailableError } from '@/integrations/storage/errors/storage.error';
import type { SentChatMessage } from '@/modules/chat/types/chat.types';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import {
  getChatAttachment,
  getChatAttachmentById,
  uploadChatAttachment,
  uploadChatAttachments,
} from '@test/support/chat-attachments';
import { createSolidPng, createSolidWebp } from '@test/support/chat-images';
import {
  assignCourier,
  countOrderMessages,
  insertOrderMessages,
  placeConfirmedOrder,
} from '@test/support/chat';
import { MISSING_ORDER_ID } from '@test/support/constants';
import { type Cookies, setOrderStatus } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';

describe('Chat attachments failure handling, concurrency, and retrieval (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let clientCookies: Cookies;
  let courierCookies: Cookies;
  let orderId: number;
  const getRoute = jest.fn();
  const uploadStream = jest.fn();
  const deleteObject = jest.fn().mockResolvedValue(undefined);
  const gatewayMock = {
    isConfigured: () => true,
    ensureBucket: jest.fn().mockResolvedValue(undefined),
    uploadStream,
    headObject: jest.fn(),
    getObjectStream: jest.fn(),
    getSignedDownloadUrl: jest.fn(),
    deleteObject,
  };

  beforeAll(async () => {
    app = await createTestApp([
      { token: OsrmService, useValue: { getRoute } },
      { token: StorageGateway, useValue: gatewayMock },
    ]);
    db = app.get<Database>(DRIZZLE);
  });

  let uploadSeq = 0;

  beforeEach(async () => {
    uploadSeq = 0;
    uploadStream.mockReset().mockImplementation(async () => ({
      key: `chat/orders/2026/11/mocked-key-${++uploadSeq}.webp`,
      sizeBytes: 120,
      contentType: STORAGE_MIME_TYPE.WEBP,
    }));
    deleteObject.mockReset().mockResolvedValue(undefined);
    await resetServiceArea(db, getRoute);
    ({ cookies: clientCookies } = await registerUser(app));
    orderId = await placeConfirmedOrder(app, db, clientCookies);
    ({ cookies: courierCookies } = await assignCourier(app, db, orderId));
  });

  afterAll(async () => {
    await app.close();
  });

  it('should map storage unavailability and delete orphan when order closes mid-upload', async () => {
    const png = await createSolidPng(8, 8);
    uploadStream
      .mockResolvedValueOnce({
        key: 'chat/orders/2026/11/partial-one.png',
        sizeBytes: 120,
        contentType: STORAGE_MIME_TYPE.PNG,
      })
      .mockRejectedValueOnce(new StorageUnavailableError(STORAGE_ERROR_CODE.UNAVAILABLE, 'down'));
    await uploadChatAttachments(app, clientCookies, orderId, [
      { buffer: png, filename: 'a.png' },
      { buffer: png, filename: 'b.png' },
    ]).expect(HttpStatus.SERVICE_UNAVAILABLE);
    expect(deleteObject).toHaveBeenCalledWith('chat/orders/2026/11/partial-one.png');

    uploadStream.mockImplementationOnce(async () => {
      await setOrderStatus(db, orderId, ORDER_STATUS.CANCELLED);
      return {
        key: 'chat/orders/2026/11/raced-orphan.png',
        sizeBytes: 120,
        contentType: STORAGE_MIME_TYPE.PNG,
      };
    });
    await uploadChatAttachment(app, clientCookies, orderId, png, 'a.png').expect(
      HttpStatus.CONFLICT,
    );
    expect(deleteObject).toHaveBeenCalledWith('chat/orders/2026/11/raced-orphan.png');
    expect(await countOrderMessages(db, orderId)).toBe(0);
  });

  it('should reject retrieval for missing message, text-only message, and orderId mismatch', async () => {
    const [textId] = await insertOrderMessages(db, orderId, [{ from: ROLE.CLIENT }]);
    const otherOrderId = await placeConfirmedOrder(app, db, clientCookies);

    await getChatAttachment(app, clientCookies, orderId, textId).expect(HttpStatus.NOT_FOUND);
    await getChatAttachment(app, clientCookies, otherOrderId, textId).expect(HttpStatus.NOT_FOUND);
    await getChatAttachment(app, courierCookies, orderId, MISSING_ORDER_ID).expect(
      HttpStatus.NOT_FOUND,
    );
    await getChatAttachmentById(app, clientCookies, orderId, textId, 1).expect(
      HttpStatus.NOT_FOUND,
    );
    await getChatAttachmentById(app, clientCookies, otherOrderId, textId, 1).expect(
      HttpStatus.NOT_FOUND,
    );
    await getChatAttachmentById(app, courierCookies, orderId, textId, 0).expect(
      HttpStatus.BAD_REQUEST,
    );
  });

  it('should handle concurrent image uploads within configured concurrency limits', async () => {
    const webp = await createSolidWebp(12, 12);
    const responses = await Promise.all(
      Array.from({ length: 6 }, () =>
        uploadChatAttachment(app, clientCookies, orderId, webp, 'c.webp'),
      ),
    );

    for (const res of responses) {
      expect(res.status).toBe(HttpStatus.CREATED);
      const body = res.body as SentChatMessage;
      expect(body.message.attachments).toHaveLength(1);
      expect(body.message.attachmentUrl).toBe(body.message.attachments[0].url);
      expect(body.message.attachmentUrl).toMatch(
        new RegExp(`^/api/orders/${orderId}/messages/${body.message.messageId}/attachments/\\d+$`),
      );
    }
    expect(await countOrderMessages(db, orderId)).toBe(6);
  });
});
