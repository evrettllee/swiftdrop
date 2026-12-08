import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { StorageGateway } from '@/integrations/storage/contracts/storage.gateway';
import { SUPPORT_ROUTES } from '@/modules/support/constants/support.constants';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import { createSolidPng, createSolidWebp } from '@test/support/chat-images';
import { resetTestData } from '@test/support/database';
import { createMemoryStorageGateway } from '@test/support/memory-storage';
import { createRoleSession } from '@test/support/profile';
import { createCourierWithProfile } from '@test/support/profile-avatars';
import {
  getSupportAttachment,
  postAuthorMessageMultipart,
  postStaffMessageMultipart,
  postTicketMultipart,
} from '@test/support/support-attachments';
import { postTicketAction } from '@test/support/support-tickets';

describe('Support ticket photo attachments courier flow and close race (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  const memoryStorage = createMemoryStorageGateway();

  beforeAll(async () => {
    app = await createTestApp([{ token: StorageGateway, useValue: memoryStorage.gateway }]);
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    memoryStorage.reset();
    await resetTestData(db);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should support courier ticket creation, photo replies, and attachment retrieval', async () => {
    const courier = await createCourierWithProfile(app, db, '2');
    const [png, webp] = await Promise.all([createSolidPng(12, 10), createSolidWebp(14, 10)]);

    const courierTicket = await postTicketMultipart(app, courier.cookies, { topic: 'app' }, [
      { buffer: webp, filename: 'c.webp' },
    ]).expect(HttpStatus.CREATED);
    const courierReply = await postAuthorMessageMultipart(
      app,
      courier.cookies,
      courierTicket.body.id,
      undefined,
      [{ buffer: png, filename: 'c2.png' }],
    ).expect(HttpStatus.CREATED);

    await getSupportAttachment(
      app,
      courier.cookies,
      courierReply.body.message.attachments[0].url,
    ).expect(HttpStatus.OK);
    await postTicketAction(
      app,
      courier.cookies,
      SUPPORT_ROUTES.CLOSE,
      courierTicket.body.id,
    ).expect(HttpStatus.OK);
    await getSupportAttachment(
      app,
      courier.cookies,
      courierReply.body.message.attachments[0].url,
    ).expect(HttpStatus.OK);
    await postAuthorMessageMultipart(app, courier.cookies, courierTicket.body.id, 'Закрыт', [
      { buffer: png, filename: 'closed.png' },
    ]).expect(HttpStatus.CONFLICT);
    expect(memoryStorage.objects.size).toBe(2);
  });

  it('should clean up uploaded objects on concurrent close and reply race', async () => {
    const client = await registerUser(app);
    const manager = await createRoleSession(app, db, ROLE.MANAGER, '2');
    const created = await postTicketMultipart(
      app,
      client.cookies,
      { topic: 'account', message: 'Вопрос' },
      [],
    ).expect(HttpStatus.CREATED);
    const ticketId = created.body.id as number;
    const png = await createSolidPng(8, 8);

    const [reply, close] = await Promise.all([
      postStaffMessageMultipart(app, manager.cookies, ticketId, undefined, [
        { buffer: png, filename: 'race.png' },
      ]),
      postTicketAction(app, client.cookies, SUPPORT_ROUTES.CLOSE, ticketId),
    ]);

    expect(close.status).toBe(HttpStatus.OK);
    expect([HttpStatus.CREATED, HttpStatus.CONFLICT]).toContain(reply.status);
    const expectedStored = reply.status === HttpStatus.CREATED ? 1 : 0;
    expect(memoryStorage.objects.size).toBe(expectedStored);
  });
});
