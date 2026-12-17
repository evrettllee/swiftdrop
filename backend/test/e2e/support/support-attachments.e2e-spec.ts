import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Socket } from 'socket.io-client';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { StorageGateway } from '@/integrations/storage/contracts/storage.gateway';
import { SOCKET_EVENTS } from '@/modules/realtime/constants/socket-events.constants';
import { supportMessageEventSchema } from '@/modules/realtime/dto/support-events.dto';
import type { SupportMessageEvent } from '@/modules/realtime/types/realtime.types';
import { createTestApp } from '@test/support/app';
import {
  createOrientationFixtureJpeg,
  createSolidPng,
  createSolidWebp,
} from '@test/support/chat-images';
import { resetTestData } from '@test/support/database';
import { createMemoryStorageGateway } from '@test/support/memory-storage';
import { listDbUserNotifications } from '@test/support/notifications';
import { createRoleSession } from '@test/support/profile';
import {
  connectAppSocket,
  emitWithAck,
  listenTestApp,
  roundTrip,
  waitForEvent,
} from '@test/support/sockets';
import {
  findSupportAttachmentRows,
  postAuthorMessageMultipart,
  postStaffMessageMultipart,
  postTicketMultipart,
} from '@test/support/support-attachments';
import {
  getStaffMessages,
  getStaffTickets,
  getTicketMessages,
  getTickets,
  postStaffMessage,
  postTicket,
  postTicketMessage,
} from '@test/support/support-tickets';

describe('Support ticket photo attachments lifecycle and realtime (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let baseUrl: string;
  const memoryStorage = createMemoryStorageGateway();
  const sockets: Socket[] = [];

  beforeAll(async () => {
    app = await createTestApp([{ token: StorageGateway, useValue: memoryStorage.gateway }]);
    db = app.get<Database>(DRIZZLE);
    baseUrl = await listenTestApp(app);
  });

  beforeEach(async () => {
    memoryStorage.reset();
    await resetTestData(db);
  });

  afterEach(() => {
    sockets.splice(0).forEach((socket) => socket.close());
  });

  afterAll(async () => {
    await app.close();
  });

  it('should support 0..3 photos at creation, photo-only and text+photo replies, realtime, and single notification', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '1');
    const manager = await createRoleSession(app, db, ROLE.MANAGER, '1');
    const [jpg, png, webp] = await Promise.all([
      createOrientationFixtureJpeg(),
      createSolidPng(12, 10),
      createSolidWebp(14, 10),
    ]);

    const jsonCreated = await postTicket(app, client.cookies, {
      topic: 'account',
      message: 'Текст',
    }).expect(HttpStatus.CREATED);
    expect(jsonCreated.body.lastMessage.attachmentCount).toBe(0);

    const created = await postTicketMultipart(
      app,
      client.cookies,
      { topic: 'payment', message: '   ' },
      [
        { buffer: jpg, filename: 'a.jpg' },
        { buffer: png, filename: 'b.png' },
        { buffer: webp, filename: 'c.webp' },
      ],
    ).expect(HttpStatus.CREATED);
    const ticketId = created.body.id as number;
    expect(created.body.lastMessage).toMatchObject({
      text: '',
      attachmentCount: 3,
      fromStaff: false,
    });

    const clientSock = await connectAppSocket(baseUrl, client.cookies);
    const staffSock = await connectAppSocket(baseUrl, manager.cookies);
    sockets.push(clientSock, staffSock);
    await emitWithAck(clientSock, SOCKET_EVENTS.TICKET_JOIN, { ticketId });
    await emitWithAck(staffSock, SOCKET_EVENTS.TICKET_JOIN, { ticketId });

    const staffEventPromise = waitForEvent<SupportMessageEvent>(
      clientSock,
      SOCKET_EVENTS.SUPPORT_MESSAGE,
    );
    const staffReply = await postStaffMessageMultipart(app, manager.cookies, ticketId, undefined, [
      { buffer: png, filename: 'r.png' },
    ]).expect(HttpStatus.CREATED);
    const staffEvent = await staffEventPromise;
    expect(supportMessageEventSchema.safeParse(staffEvent).success).toBe(true);
    expect(staffReply.body.message.attachments[0].url).toMatch(
      /^\/api\/manager\/support\/tickets\//,
    );
    expect(staffEvent.message.attachments[0].url).toMatch(/^\/api\/support\/tickets\//);

    const authorFollowUp = await postAuthorMessageMultipart(
      app,
      client.cookies,
      ticketId,
      'Добавил фото',
      [{ buffer: jpg, filename: 'f.jpg' }],
    ).expect(HttpStatus.CREATED);
    expect(authorFollowUp.body.message.attachments).toHaveLength(1);
    await postTicketMessage(app, client.cookies, ticketId, 'Обычный текст').expect(
      HttpStatus.CREATED,
    );
    await postStaffMessage(app, manager.cookies, ticketId, 'Ответ текстом').expect(
      HttpStatus.CREATED,
    );

    const authorMsgs = await getTicketMessages(app, client.cookies, ticketId).expect(HttpStatus.OK);
    const staffMsgs = await getStaffMessages(app, manager.cookies, ticketId).expect(HttpStatus.OK);
    expect(authorMsgs.body.items).toHaveLength(5);
    expect(staffMsgs.body.items[4].attachments).toHaveLength(3);
    expect(await findSupportAttachmentRows(db, staffMsgs.body.items[4].id)).toHaveLength(3);
    expect((await getTickets(app, client.cookies)).body.items[0].lastMessage.attachmentCount).toBe(
      0,
    );
    expect(
      (await getStaffTickets(app, manager.cookies, { view: 'open' })).body.items[0].lastMessage
        .attachmentCount,
    ).toBe(0);

    const managerNotes = await listDbUserNotifications(db, manager.userId);
    expect(managerNotes.filter((n) => n.category === NOTIFICATION_CATEGORY.SUPPORT)).toHaveLength(
      4,
    );
    expect(managerNotes.some((n) => n.category !== NOTIFICATION_CATEGORY.SUPPORT)).toBe(false);
    expect(memoryStorage.objects.size).toBe(5);
    await roundTrip(clientSock);
  });
});
