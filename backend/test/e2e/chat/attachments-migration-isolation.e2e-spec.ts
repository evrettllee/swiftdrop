import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq, sql } from 'drizzle-orm';
import { Readable } from 'node:stream';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { messages, orderMessageAttachments, orders } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { STORAGE_MIME_TYPE } from '@/integrations/storage/constants/storage.constants';
import { StorageGateway } from '@/integrations/storage/contracts/storage.gateway';
import type { ChatHistory } from '@/modules/chat/types/chat.types';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import { assignCourier, getChatHistory, placeConfirmedOrder } from '@test/support/chat';
import { getChatAttachment, getChatAttachmentById } from '@test/support/chat-attachments';
import type { Cookies } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';

describe('Order chat attachments schema constraints and legacy backfill (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let clientCookies: Cookies;
  let orderId: number;
  const getRoute = jest.fn();
  const gatewayMock = {
    isConfigured: () => true,
    ensureBucket: jest.fn().mockResolvedValue(undefined),
    uploadStream: jest.fn(),
    headObject: jest.fn(),
    getObjectStream: jest.fn(async (key: string) => ({
      stream: Readable.from([Buffer.from(`blob:${key}`)]),
      contentType: STORAGE_MIME_TYPE.JPEG,
      sizeBytes: 5 + key.length,
    })),
    getSignedDownloadUrl: jest.fn(),
    deleteObject: jest.fn().mockResolvedValue(undefined),
  };

  beforeAll(async () => {
    app = await createTestApp([
      { token: OsrmService, useValue: { getRoute } },
      { token: StorageGateway, useValue: gatewayMock },
    ]);
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    ({ cookies: clientCookies } = await registerUser(app));
    orderId = await placeConfirmedOrder(app, db, clientCookies);
    await assignCourier(app, db, orderId);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should enforce child table bounds, uniqueness, and support idempotent legacy backfill', async () => {
    const [order] = await db
      .select({ clientId: orders.clientId, courierId: orders.courierId })
      .from(orders)
      .where(eq(orders.orderId, orderId));
    const legacyKey = 'chat/orders/2026/01/legacy-backfill.jpg';
    const [legacyMsg] = await db
      .insert(messages)
      .values({
        senderId: order.clientId,
        receiverId: order.courierId,
        orderId,
        content: 'Старое фото',
        attachmentUrl: legacyKey,
      })
      .returning({ messageId: messages.messageId, sentAt: messages.sentAt });

    await db.execute(sql`
      INSERT INTO order_message_attachments (message_id, position, object_key, mime_type)
      SELECT message_id, 0, attachment_url, 'application/octet-stream'
      FROM messages
      WHERE order_id IS NOT NULL AND attachment_url IS NOT NULL AND attachment_url <> ''
      ON CONFLICT DO NOTHING
    `);

    const [child] = await db
      .select()
      .from(orderMessageAttachments)
      .where(eq(orderMessageAttachments.messageId, legacyMsg.messageId));
    expect(child).toMatchObject({
      position: 0,
      objectKey: legacyKey,
      sizeBytes: null,
      width: null,
      height: null,
    });

    await expect(
      db.insert(orderMessageAttachments).values({
        messageId: legacyMsg.messageId,
        position: 5,
        objectKey: 'x/1.jpg',
        mimeType: 'image/jpeg',
      }),
    ).rejects.toThrow();
    await expect(
      db.insert(orderMessageAttachments).values({
        messageId: legacyMsg.messageId,
        position: 0,
        objectKey: 'x/2.jpg',
        mimeType: 'image/jpeg',
      }),
    ).rejects.toThrow();

    const history = (await getChatHistory(app, clientCookies, orderId).expect(HttpStatus.OK))
      .body as ChatHistory;
    expect(history.items[0].messageId).toBe(legacyMsg.messageId);
    expect(new Date(history.items[0].sentAt).toISOString()).toBe(legacyMsg.sentAt.toISOString());
    expect(history.items[0].attachments[0].url).toBe(
      `/api/orders/${orderId}/messages/${legacyMsg.messageId}/attachments/${child.attachmentId}`,
    );

    await getChatAttachment(app, clientCookies, orderId, legacyMsg.messageId).expect(HttpStatus.OK);
    await getChatAttachmentById(
      app,
      clientCookies,
      orderId,
      legacyMsg.messageId,
      child.attachmentId,
    ).expect(HttpStatus.OK);
  });
});
