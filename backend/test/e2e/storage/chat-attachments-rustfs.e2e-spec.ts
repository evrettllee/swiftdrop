import './setup-storage-env';
import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import sharp from 'sharp';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { StorageService } from '@/integrations/storage/services/storage.service';
import type { MessageNewEvent, SentChatMessage } from '@/modules/chat/types/chat.types';
import { SOCKET_EVENTS } from '@/modules/realtime/constants/socket-events.constants';
import { createAdmin } from '@test/support/admin';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import { addCourierSession } from '@test/support/assignment';
import {
  findStoredMessageRow,
  getChatAttachment,
  getChatAttachmentById,
  uploadChatAttachment,
} from '@test/support/chat-attachments';
import { createOrientationFixtureJpeg } from '@test/support/chat-images';
import { assignCourier, OpenSockets, placeConfirmedOrder } from '@test/support/chat';
import { CAR, SECOND_COURIER_ACCOUNT } from '@test/support/couriers';
import { MINSK_PICKUP } from '@test/support/fixtures';
import { createManager } from '@test/support/manager';
import { type Cookies, SECOND_CLIENT } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';
import { collectEvents, joinOrderRoom, listenTestApp, roundTrip } from '@test/support/sockets';
import { ensureStorageTestEnv } from './storage-test-helpers';

describe('Chat JPEG orientation, EXIF removal, private RustFS retrieval & realtime (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let storage: StorageService;
  let baseUrl: string;
  let storageEndpoint: string;
  let storageBucket: string;
  let clientCookies: Cookies;
  let courierCookies: Cookies;
  let orderId: number;
  const sockets = new OpenSockets();
  const getRoute = jest.fn();
  const createdKeys: string[] = [];

  beforeAll(async () => {
    ({ endpoint: storageEndpoint, bucket: storageBucket } = ensureStorageTestEnv());
    app = await createTestApp([{ token: OsrmService, useValue: { getRoute } }]);
    db = app.get<Database>(DRIZZLE);
    storage = app.get(StorageService);
    baseUrl = await listenTestApp(app);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    ({ cookies: clientCookies } = await registerUser(app));
    orderId = await placeConfirmedOrder(app, db, clientCookies);
    ({ cookies: courierCookies } = await assignCourier(app, db, orderId));
  });

  afterEach(() => {
    sockets.closeAll();
  });

  afterAll(async () => {
    await Promise.all(createdKeys.map((k) => storage.deleteObjectSafely(k, 'after_all')));
    await app.close();
  });

  it('should normalize JPEG, strip metadata, store privately in RustFS, stream, and emit realtime', async () => {
    const clientSocket = await sockets.connect(baseUrl, clientCookies);
    const courierSocket = await sockets.connect(baseUrl, courierCookies);
    await Promise.all([clientSocket, courierSocket].map((s) => joinOrderRoom(s, { orderId })));
    const courierMsgs = collectEvents<MessageNewEvent>(courierSocket, SOCKET_EVENTS.MESSAGE_NEW);

    const res = await uploadChatAttachment(
      app,
      clientCookies,
      orderId,
      await createOrientationFixtureJpeg(),
      'private-gps-photo.jpg',
      '  Фото посылки у входа  ',
    ).expect(HttpStatus.CREATED);

    const { message } = res.body as SentChatMessage;
    expect(message).toMatchObject({
      senderRole: ROLE.CLIENT,
      content: 'Фото посылки у входа',
      attachmentUrl: `/api/orders/${orderId}/messages/${message.messageId}/attachments/${message.attachments[0].attachmentId}`,
      isRead: false,
    });
    expect(message.attachments).toHaveLength(1);

    const dbRow = await findStoredMessageRow(db, message.messageId);
    expect(dbRow.attachmentUrl).toBeNull();
    expect(dbRow.attachments).toHaveLength(1);
    const objectKey = dbRow.attachments[0].objectKey;
    expect(objectKey).toMatch(/^chat\/orders\/\d{4}\/\d{2}\/.+\.jpg$/);
    createdKeys.push(objectKey);

    const anonymousRes = await fetch(`${storageEndpoint}/${storageBucket}/${objectKey}`);
    expect(anonymousRes.status).toBe(403);

    const downloadRes = await getChatAttachmentById(
      app,
      courierCookies,
      orderId,
      message.messageId,
      message.attachments[0].attachmentId,
    )
      .buffer(true)
      .expect(HttpStatus.OK);
    await getChatAttachment(app, courierCookies, orderId, message.messageId)
      .buffer(true)
      .expect(HttpStatus.OK);
    expect(downloadRes.headers['x-content-type-options']).toBe('nosniff');
    expect(downloadRes.headers['cache-control']).toBe('private, max-age=0, must-revalidate');
    expect(downloadRes.headers['vary']).toBe('Cookie');
    expect(downloadRes.headers['etag']).toBeDefined();
    await getChatAttachmentById(
      app,
      courierCookies,
      orderId,
      message.messageId,
      message.attachments[0].attachmentId,
    )
      .set('If-None-Match', downloadRes.headers['etag'])
      .expect(HttpStatus.NOT_MODIFIED);

    const meta = await sharp(downloadRes.body as Buffer).metadata();
    expect(meta).toMatchObject({ format: 'jpeg', width: 8, height: 12 });
    expect([meta.orientation, meta.exif, meta.xmp].every((v) => v === undefined)).toBe(true);

    const { cookies: outsiderClient } = await registerUser(app, SECOND_CLIENT);
    const { cookies: outsiderCourier } = await addCourierSession(
      app,
      db,
      SECOND_COURIER_ACCOUNT,
      CAR,
      MINSK_PICKUP,
    );
    const adminCookies = await createAdmin(app, db);
    const managerCookies = await createManager(app, db);
    const attId = message.attachments[0].attachmentId;
    await getChatAttachment(app, outsiderClient, orderId, message.messageId).expect(HttpStatus.NOT_FOUND);
    await getChatAttachmentById(app, outsiderClient, orderId, message.messageId, attId).expect(HttpStatus.NOT_FOUND);
    await getChatAttachment(app, outsiderCourier, orderId, message.messageId).expect(HttpStatus.NOT_FOUND);
    await getChatAttachmentById(app, outsiderCourier, orderId, message.messageId, attId).expect(HttpStatus.NOT_FOUND);
    await getChatAttachment(app, adminCookies, orderId, message.messageId).expect(HttpStatus.FORBIDDEN);
    await getChatAttachmentById(app, adminCookies, orderId, message.messageId, attId).expect(HttpStatus.FORBIDDEN);
    await getChatAttachment(app, managerCookies, orderId, message.messageId).expect(HttpStatus.FORBIDDEN);
    await getChatAttachmentById(app, managerCookies, orderId, message.messageId, attId).expect(HttpStatus.FORBIDDEN);

    await Promise.all([clientSocket, courierSocket].map((s) => roundTrip(s)));
    expect(courierMsgs).toEqual([{ orderId, message }]);
  });
});
