import './setup-storage-env';
import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { messages } from '@/database/schema';
import {
  StorageObjectNotFoundError,
  StorageUnavailableError,
} from '@/integrations/storage/errors/storage.error';
import { StorageService } from '@/integrations/storage/services/storage.service';
import { SupportTicketsService } from '@/modules/support/services/support-tickets.service';
import { createTestApp } from '@test/support/app';
import {
  createOrientationFixtureJpeg,
  createSolidPng,
  createSolidWebp,
} from '@test/support/chat-images';
import { resetTestData } from '@test/support/database';
import { createRoleSession } from '@test/support/profile';
import {
  findSupportAttachmentRows,
  getSupportAttachment,
  postAuthorMessageMultipart,
  postTicketMultipart,
} from '@test/support/support-attachments';
import { getTicketMessages } from '@test/support/support-tickets';
import { ensureStorageTestEnv } from './storage-test-helpers';

describe('Support ticket photo attachments private RustFS lifecycle (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let storage: StorageService;
  let ticketsService: SupportTicketsService;
  let storageEndpoint: string;
  let storageBucket: string;
  const createdKeys: string[] = [];

  beforeAll(async () => {
    ({ endpoint: storageEndpoint, bucket: storageBucket } = ensureStorageTestEnv());
    app = await createTestApp();
    db = app.get<Database>(DRIZZLE);
    storage = app.get(StorageService);
    ticketsService = app.get(SupportTicketsService);
  });

  beforeEach(async () => {
    await resetTestData(db);
  });

  afterAll(async () => {
    await Promise.all(createdKeys.map((key) => storage.deleteObjectSafely(key, 'after_all')));
    await app.close();
  });

  it('should store 3 stripped photos privately in RustFS, stream with headers, and cascade delete rows', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '1');
    const manager = await createRoleSession(app, db, ROLE.MANAGER, '1');
    const [jpg, png, webp] = await Promise.all([
      createOrientationFixtureJpeg(),
      createSolidPng(16, 12),
      createSolidWebp(20, 10),
    ]);

    const created = await postTicketMultipart(
      app,
      client.cookies,
      { topic: 'account', message: 'Три фото' },
      [
        { buffer: jpg, filename: 'exif.jpg' },
        { buffer: png, filename: 'p.png' },
        { buffer: webp, filename: 'w.webp' },
      ],
    ).expect(HttpStatus.CREATED);
    const ticketId = created.body.id as number;
    const msgList = await getTicketMessages(app, client.cookies, ticketId).expect(HttpStatus.OK);
    const message = msgList.body.items[0];
    const rows = await findSupportAttachmentRows(db, message.id);
    expect(rows).toHaveLength(3);
    rows.forEach((row) => {
      expect(row.objectKey).toMatch(/^support\/tickets\/\d{4}\/\d{2}\/.+/);
      createdKeys.push(row.objectKey);
    });

    const direct = await fetch(`${storageEndpoint}/${storageBucket}/${rows[0].objectKey}`);
    expect(direct.status).toBe(HttpStatus.FORBIDDEN);

    const authorPath = message.attachments[0].url as string;
    const staffPath = authorPath.replace('/api/support/tickets/', '/api/manager/support/tickets/');
    const download = await getSupportAttachment(app, manager.cookies, staffPath)
      .buffer(true)
      .expect(HttpStatus.OK);
    expect(download.headers['x-content-type-options']).toBe('nosniff');
    expect(download.headers['cache-control']).toBe('private, no-store');
    expect(download.headers['vary']).toBe('Cookie');
    expect(download.headers['etag']).toBeUndefined();
    expect(download.headers['content-disposition']).toMatch(/^inline;/);
    await getSupportAttachment(app, manager.cookies, authorPath).expect(HttpStatus.FORBIDDEN);
    await getSupportAttachment(app, client.cookies, staffPath).expect(HttpStatus.FORBIDDEN);
    const meta = await sharp(download.body as Buffer).metadata();
    expect(meta).toMatchObject({ format: 'jpeg', width: 8, height: 12 });
    expect([meta.orientation, meta.exif, meta.xmp, meta.iptc].every((v) => v === undefined)).toBe(
      true,
    );

    await db.delete(messages).where(eq(messages.messageId, message.id));
    expect(await findSupportAttachmentRows(db, message.id)).toEqual([]);
  });

  it('should clean up partial upload and DB rollback, but keep objects after post-commit failure', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '2');
    const created = await postTicketMultipart(
      app,
      client.cookies,
      { topic: 'payment', message: 'Ок' },
      [],
    ).expect(HttpStatus.CREATED);
    const ticketId = created.body.id as number;
    const png = await createSolidPng(10, 10);

    const origUpload = storage.uploadStream.bind(storage);
    const uploadSpy = jest.spyOn(storage, 'uploadStream');
    uploadSpy
      .mockImplementationOnce(async (input) => {
        const meta = await origUpload(input);
        createdKeys.push(meta.key);
        return meta;
      })
      .mockRejectedValueOnce(new StorageUnavailableError('storage_unavailable', 'down'));

    await postAuthorMessageMultipart(app, client.cookies, ticketId, undefined, [
      { buffer: png, filename: '1.png' },
      { buffer: png, filename: '2.png' },
    ]).expect(HttpStatus.SERVICE_UNAVAILABLE);
    await expect(storage.headObject(createdKeys[createdKeys.length - 1])).rejects.toThrow(
      StorageObjectNotFoundError,
    );
    uploadSpy.mockRestore();

    const getSpy = jest
      .spyOn(ticketsService, 'get')
      .mockRejectedValueOnce(new Error('post-commit read failure'));
    const uploadCommitSpy = jest.spyOn(storage, 'uploadStream');
    await postTicketMultipart(app, client.cookies, { topic: 'account' }, [
      { buffer: png, filename: 'keep.png' },
    ]).expect(HttpStatus.INTERNAL_SERVER_ERROR);
    const committedMeta = await uploadCommitSpy.mock.results[0]?.value;
    createdKeys.push(committedMeta.key);
    await expect(storage.headObject(committedMeta.key)).resolves.toMatchObject({
      key: committedMeta.key,
    });
    getSpy.mockRestore();
    uploadCommitSpy.mockRestore();
  });
});
