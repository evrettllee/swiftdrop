import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { messages, supportMessageAttachments } from '@/database/schema';
import { createTestApp } from '@test/support/app';
import { resetTestData } from '@test/support/database';
import { createRoleSession } from '@test/support/profile';
import { postTicketMultipart } from '@test/support/support-attachments';

describe('Support ticket photo attachments DB constraints (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetTestData(db);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should enforce support_message_attachments check and unique constraints at DB level', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '4');
    const created = await postTicketMultipart(
      app,
      client.cookies,
      { topic: 'account', message: 'DB' },
      [],
    ).expect(HttpStatus.CREATED);
    const [msg] = await db
      .select({ messageId: messages.messageId })
      .from(messages)
      .where(eq(messages.ticketId, created.body.id));

    await db.insert(supportMessageAttachments).values({
      messageId: msg.messageId,
      position: 0,
      objectKey: 'support/tickets/2026/12/k1.png',
      mimeType: 'image/png',
      sizeBytes: 10,
      width: 10,
      height: 10,
    });
    await expect(
      db.insert(supportMessageAttachments).values({
        messageId: msg.messageId,
        position: 0,
        objectKey: 'support/tickets/2026/12/k2.png',
        mimeType: 'image/png',
        sizeBytes: 10,
        width: 10,
        height: 10,
      }),
    ).rejects.toThrow();
    await expect(
      db.insert(supportMessageAttachments).values({
        messageId: msg.messageId,
        position: 1,
        objectKey: 'support/tickets/2026/12/k1.png',
        mimeType: 'image/png',
        sizeBytes: 10,
        width: 10,
        height: 10,
      }),
    ).rejects.toThrow();
    await expect(
      db.insert(supportMessageAttachments).values({
        messageId: msg.messageId,
        position: 3,
        objectKey: 'support/tickets/2026/12/k3.png',
        mimeType: 'image/png',
        sizeBytes: 10,
        width: 10,
        height: 10,
      }),
    ).rejects.toThrow();
    await expect(
      db.insert(supportMessageAttachments).values({
        messageId: msg.messageId,
        position: 1,
        objectKey: 'support/tickets/2026/12/k4.png',
        mimeType: 'image/png',
        sizeBytes: 0,
        width: 10,
        height: 10,
      }),
    ).rejects.toThrow();
  });
});
