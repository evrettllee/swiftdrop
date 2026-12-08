import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { MEDIA_IMAGE_MAX_BYTES } from '@/integrations/media/constants/media.constants';
import { StorageGateway } from '@/integrations/storage/contracts/storage.gateway';
import { createAdmin } from '@test/support/admin';
import { createTestApp } from '@test/support/app';
import { createAnimatedWebpFixture, createApngFixture } from '@test/support/chat-animated-images';
import { createSolidPng } from '@test/support/chat-images';
import { resetTestData } from '@test/support/database';
import { createMemoryStorageGateway } from '@test/support/memory-storage';
import { createRoleSession } from '@test/support/profile';
import {
  getSupportAttachment,
  postAuthorMessageMultipart,
  postStaffMessageMultipart,
  postTicketMultipart,
} from '@test/support/support-attachments';

describe('Support ticket photo attachments validation and access control (e2e)', () => {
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

  it('should reject empty, >3 files, oversized, HEIC, animated, and unknown multipart fields', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '1');
    const png = await createSolidPng(8, 8);
    const heic = Buffer.from('\x00\x00\x00\x18ftypheic\x00\x00\x00\x00mif1heic');

    await postTicketMultipart(app, client.cookies, { topic: 'account', message: '   ' }, []).expect(
      HttpStatus.BAD_REQUEST,
    );
    await postTicketMultipart(app, client.cookies, { topic: 'account', extra: 'bad' }, [
      { buffer: png, filename: 'ok.png' },
    ]).expect(HttpStatus.BAD_REQUEST);
    const created = await postTicketMultipart(
      app,
      client.cookies,
      { topic: 'account', message: 'Ок' },
      [],
    ).expect(HttpStatus.CREATED);
    const ticketId = created.body.id as number;

    await postAuthorMessageMultipart(app, client.cookies, ticketId, '  ', []).expect(
      HttpStatus.BAD_REQUEST,
    );
    await postAuthorMessageMultipart(
      app,
      client.cookies,
      ticketId,
      undefined,
      [1, 2, 3, 4].map((i) => ({ buffer: png, filename: `${i}.png` })),
    ).expect(HttpStatus.BAD_REQUEST);
    await postAuthorMessageMultipart(app, client.cookies, ticketId, undefined, [
      { buffer: Buffer.alloc(MEDIA_IMAGE_MAX_BYTES + 1, 0xff), filename: 'big.jpg' },
    ]).expect(HttpStatus.PAYLOAD_TOO_LARGE);

    const heicRes = await postAuthorMessageMultipart(app, client.cookies, ticketId, undefined, [
      { buffer: heic, filename: 'a.heic' },
    ]).expect(HttpStatus.UNSUPPORTED_MEDIA_TYPE);
    expect(heicRes.body.message).toContain('HEIC');

    await postAuthorMessageMultipart(app, client.cookies, ticketId, undefined, [
      { buffer: await createApngFixture(), filename: 'a.png' },
    ]).expect(HttpStatus.UNSUPPORTED_MEDIA_TYPE);
    await postAuthorMessageMultipart(app, client.cookies, ticketId, undefined, [
      { buffer: await createAnimatedWebpFixture(), filename: 'w.webp' },
    ]).expect(HttpStatus.UNSUPPORTED_MEDIA_TYPE);
    await postAuthorMessageMultipart(app, client.cookies, ticketId, undefined, [
      { buffer: Buffer.from('<svg/>'), filename: 's.svg' },
    ]).expect(HttpStatus.UNSUPPORTED_MEDIA_TYPE);
    expect(memoryStorage.objects.size).toBe(0);
  });

  it('should enforce cross-ticket anti-enumeration and block administrator access', async () => {
    await createRoleSession(app, db, ROLE.CLIENT, '1');
    const owner = await createRoleSession(app, db, ROLE.CLIENT, '2');
    const stranger = await createRoleSession(app, db, ROLE.CLIENT, '3');
    const adminCookies = await createAdmin(app, db);
    const png = await createSolidPng(10, 10);

    const t1 = await postTicketMultipart(app, owner.cookies, { topic: 'payment' }, [
      { buffer: png, filename: '1.png' },
    ]).expect(HttpStatus.CREATED);
    const t2 = await postTicketMultipart(app, stranger.cookies, { topic: 'payment' }, [
      { buffer: png, filename: '2.png' },
    ]).expect(HttpStatus.CREATED);
    const r1 = await postAuthorMessageMultipart(app, owner.cookies, t1.body.id, undefined, [
      { buffer: png, filename: 'r.png' },
    ]).expect(HttpStatus.CREATED);
    const url = r1.body.message.attachments[0].url as string;

    await getSupportAttachment(app, owner.cookies, url).expect(HttpStatus.OK);
    await getSupportAttachment(app, stranger.cookies, url).expect(HttpStatus.NOT_FOUND);
    await getSupportAttachment(
      app,
      owner.cookies,
      url.replace(`/tickets/${t1.body.id}/`, `/tickets/${t2.body.id}/`),
    ).expect(HttpStatus.NOT_FOUND);
    await getSupportAttachment(app, adminCookies, url).expect(HttpStatus.FORBIDDEN);
    await getSupportAttachment(
      app,
      adminCookies,
      url.replace('/api/support/tickets/', '/api/manager/support/tickets/'),
    ).expect(HttpStatus.FORBIDDEN);
    await postTicketMultipart(app, adminCookies, { topic: 'payment' }, [
      { buffer: png, filename: 'a.png' },
    ]).expect(HttpStatus.FORBIDDEN);
    await postStaffMessageMultipart(app, adminCookies, t1.body.id, 'Нет', [
      { buffer: png, filename: 'a.png' },
    ]).expect(HttpStatus.FORBIDDEN);
  });
});
