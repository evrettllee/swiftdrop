import './setup-storage-env';
import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { notifications } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { StorageService } from '@/integrations/storage/services/storage.service';
import type { SentChatMessage } from '@/modules/chat/types/chat.types';
import type { NotificationNewEvent } from '@/modules/notifications/types/notifications.types';
import { SOCKET_EVENTS } from '@/modules/realtime/constants/socket-events.constants';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import {
  findStoredMessageRow,
  uploadChatAttachment,
  uploadChatAttachments,
} from '@test/support/chat-attachments';
import { createSolidPng } from '@test/support/chat-images';
import { assignCourier, OpenSockets, placeConfirmedOrder } from '@test/support/chat';
import { type Cookies } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';
import { collectEvents, joinOrderRoom, listenTestApp, roundTrip } from '@test/support/sockets';
import { patchMySettings } from '@test/support/user-settings';

describe('Chat photo attachments without persistent notifications integration (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let storage: StorageService;
  let baseUrl: string;
  let clientCookies: Cookies;
  let clientUserId: number;
  let courierCookies: Cookies;
  let orderId: number;
  const sockets = new OpenSockets();
  const getRoute = jest.fn();
  const createdKeys: string[] = [];

  beforeAll(async () => {
    app = await createTestApp([{ token: OsrmService, useValue: { getRoute } }]);
    db = app.get<Database>(DRIZZLE);
    storage = app.get(StorageService);
    baseUrl = await listenTestApp(app);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    const registered = await registerUser(app);
    clientCookies = registered.cookies;
    clientUserId = registered.body.user.userId;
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

  it('should persist and stream chat attachment messages without creating persistent notifications', async () => {
    const clientSocket = await sockets.connect(baseUrl, clientCookies);
    const courierSocket = await sockets.connect(baseUrl, courierCookies);
    await Promise.all([clientSocket, courierSocket].map((s) => joinOrderRoom(s, { orderId })));
    const courierMessages = collectEvents<{ orderId: number; message: SentChatMessage['message'] }>(
      courierSocket,
      SOCKET_EVENTS.MESSAGE_NEW,
    );
    const courierNotifs = collectEvents<NotificationNewEvent>(
      courierSocket,
      SOCKET_EVENTS.NOTIFICATION_NEW,
    );
    const clientNotifs = collectEvents<NotificationNewEvent>(
      clientSocket,
      SOCKET_EVENTS.NOTIFICATION_NEW,
    );

    const png = await createSolidPng(10, 10);
    const clientRes = await uploadChatAttachments(app, clientCookies, orderId, [
      { buffer: png, filename: 'c1.png' },
      { buffer: png, filename: 'c2.png' },
    ]).expect(HttpStatus.CREATED);
    const clientMsg = (clientRes.body as SentChatMessage).message;
    const row = await findStoredMessageRow(db, clientMsg.messageId);
    expect(row.attachments).toHaveLength(2);
    createdKeys.push(...row.attachments.map((item) => item.objectKey));

    await Promise.all([clientSocket, courierSocket].map((s) => roundTrip(s)));
    expect(courierMessages).toHaveLength(1);
    expect(courierNotifs).toHaveLength(0);
    expect(clientNotifs).toHaveLength(0);

    expect(
      await db
        .select()
        .from(notifications)
        .where(eq(notifications.eventKey, `chat_message:${clientMsg.messageId}`)),
    ).toHaveLength(0);

    const courierRes = await uploadChatAttachment(
      app,
      courierCookies,
      orderId,
      png,
      'd.png',
    ).expect(HttpStatus.CREATED);
    const courierMsg = (courierRes.body as SentChatMessage).message;
    createdKeys.push(
      ...(await findStoredMessageRow(db, courierMsg.messageId)).attachments.map((i) => i.objectKey),
    );
    expect(
      await db.select().from(notifications).where(eq(notifications.userId, clientUserId)),
    ).toHaveLength(0);
  });

  it('should reject chat notification preference updates cleanly and never create persistent notifications', async () => {
    await patchMySettings(app, clientCookies)
      .send({ notifications: { chat: false } })
      .expect(HttpStatus.BAD_REQUEST);
    const res = await uploadChatAttachment(
      app,
      courierCookies,
      orderId,
      await createSolidPng(10, 10),
      'muted.png',
    ).expect(HttpStatus.CREATED);
    const msg = (res.body as SentChatMessage).message;
    createdKeys.push(
      ...(await findStoredMessageRow(db, msg.messageId)).attachments.map((i) => i.objectKey),
    );
    expect(
      await db
        .select()
        .from(notifications)
        .where(eq(notifications.eventKey, `chat_message:${msg.messageId}`)),
    ).toHaveLength(0);
  });
});
