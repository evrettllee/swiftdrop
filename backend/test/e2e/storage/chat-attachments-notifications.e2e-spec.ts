import './setup-storage-env';
import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { and, eq } from 'drizzle-orm';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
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

describe('Chat photo attachments persistent notifications integration (e2e)', () => {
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

  it('should emit one chat notification per image, notify counterpart only, and omit keys', async () => {
    const clientSocket = await sockets.connect(baseUrl, clientCookies);
    const courierSocket = await sockets.connect(baseUrl, courierCookies);
    await Promise.all([clientSocket, courierSocket].map((s) => joinOrderRoom(s, { orderId })));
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
    expect(courierNotifs).toHaveLength(1);
    expect(clientNotifs).toHaveLength(0);
    expect(JSON.stringify(courierNotifs[0])).not.toContain(row.attachments[0].objectKey);

    const [notif] = await db
      .select()
      .from(notifications)
      .where(eq(notifications.eventKey, `chat_message:${clientMsg.messageId}`));
    expect(notif).toMatchObject({
      userId: row.receiverId,
      category: NOTIFICATION_CATEGORY.CHAT,
      eventType: NOTIFICATION_EVENT_TYPE.ORDER_CHAT_MESSAGE,
      title: 'Новое сообщение',
    });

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
      await db
        .select()
        .from(notifications)
        .where(
          and(
            eq(notifications.userId, clientUserId),
            eq(notifications.eventKey, `chat_message:${courierMsg.messageId}`),
          ),
        ),
    ).toHaveLength(1);
  });

  it('should suppress persistent notification when chat notifications are disabled', async () => {
    await patchMySettings(app, clientCookies)
      .send({ notifications: { chat: false } })
      .expect(HttpStatus.OK);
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
