import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Socket } from 'socket.io-client';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { StorageGateway } from '@/integrations/storage/contracts/storage.gateway';
import { SOCKET_EVENTS } from '@/modules/realtime/constants/socket-events.constants';
import { supportMessageEventSchema } from '@/modules/realtime/dto/support-events.dto';
import type { SupportMessageEvent } from '@/modules/realtime/types/realtime.types';
import { createTestApp } from '@test/support/app';
import { createSolidPng } from '@test/support/chat-images';
import { resetTestData } from '@test/support/database';
import { createMemoryStorageGateway } from '@test/support/memory-storage';
import { createRoleSession } from '@test/support/profile';
import {
  connectAppSocket,
  emitWithAck,
  listenTestApp,
  waitForEvent,
} from '@test/support/sockets';
import {
  getSupportAttachment,
  postAuthorMessageMultipart,
  postStaffMessageMultipart,
} from '@test/support/support-attachments';
import { postTicket } from '@test/support/support-tickets';

describe('Support realtime attachment URL scoping (e2e)', () => {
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

  it('should emit role-scoped attachment URLs to both author and manager sockets and allow download', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '1');
    const manager = await createRoleSession(app, db, ROLE.MANAGER, '1');
    const png = await createSolidPng(12, 10);
    const created = await postTicket(app, client.cookies, {
      topic: 'account',
      message: 'Нужна помощь',
    }).expect(HttpStatus.CREATED);
    const ticketId = created.body.id as number;

    const clientSock = await connectAppSocket(baseUrl, client.cookies);
    const staffSock = await connectAppSocket(baseUrl, manager.cookies);
    sockets.push(clientSock, staffSock);
    expect(await emitWithAck(clientSock, SOCKET_EVENTS.TICKET_JOIN, { ticketId })).toEqual({
      ok: true,
    });
    expect(await emitWithAck(staffSock, SOCKET_EVENTS.TICKET_JOIN, { ticketId })).toEqual({
      ok: true,
    });

    const staffToAuthor = waitForEvent<SupportMessageEvent>(
      clientSock,
      SOCKET_EVENTS.SUPPORT_MESSAGE,
    );
    const staffReply = await postStaffMessageMultipart(
      app,
      manager.cookies,
      ticketId,
      undefined,
      [{ buffer: png, filename: 'staff.png' }],
    ).expect(HttpStatus.CREATED);
    const clientEvent = await staffToAuthor;

    expect(supportMessageEventSchema.safeParse(clientEvent).success).toBe(true);
    const staffOwnUrl = staffReply.body.message.attachments[0].url as string;
    const clientEventUrl = clientEvent.message.attachments[0]?.url ?? '';
    expect(staffOwnUrl).toMatch(/^\/api\/manager\/support\/tickets\//);
    expect(clientEventUrl).toMatch(/^\/api\/support\/tickets\//);
    await getSupportAttachment(app, client.cookies, clientEventUrl).expect(HttpStatus.OK);
    await getSupportAttachment(app, client.cookies, staffOwnUrl).expect(HttpStatus.FORBIDDEN);

    const authorToStaff = waitForEvent<SupportMessageEvent>(
      staffSock,
      SOCKET_EVENTS.SUPPORT_MESSAGE,
    );
    const authorReply = await postAuthorMessageMultipart(
      app,
      client.cookies,
      ticketId,
      undefined,
      [{ buffer: png, filename: 'author.png' }],
    ).expect(HttpStatus.CREATED);
    const staffEvent = await authorToStaff;

    expect(supportMessageEventSchema.safeParse(staffEvent).success).toBe(true);
    const authorOwnUrl = authorReply.body.message.attachments[0].url as string;
    const staffEventUrl = staffEvent.message.attachments[0]?.url ?? '';
    expect(authorOwnUrl).toMatch(/^\/api\/support\/tickets\//);
    expect(staffEventUrl).toMatch(/^\/api\/manager\/support\/tickets\//);
    await getSupportAttachment(app, manager.cookies, staffEventUrl).expect(HttpStatus.OK);
    await getSupportAttachment(app, manager.cookies, authorOwnUrl).expect(HttpStatus.FORBIDDEN);
  });
});
