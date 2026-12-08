import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { CSRF_HEADER_NAME, CSRF_HEADER_VALUE } from '@/common/constants/csrf.constants';
import { GLOBAL_PREFIX } from '@/common/constants/http.constants';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { MEDIA_IMAGE_MAX_BYTES } from '@/integrations/media/constants/media.constants';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { StorageGateway } from '@/integrations/storage/contracts/storage.gateway';
import { SUPPORT_ATTACHMENT_FILE_FIELD } from '@/modules/support/constants/support-attachments.constants';
import { SUPPORT_ERROR_CODE, SUPPORT_ROUTES } from '@/modules/support/constants/support.constants';
import { createTestApp } from '@test/support/app';
import { COOKIE_HEADER } from '@test/support/auth';
import { createSolidPng } from '@test/support/chat-images';
import { createMemoryStorageGateway } from '@test/support/memory-storage';
import { placeOrders } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';
import { createRoleSession } from '@test/support/profile';
import { postAuthorMessageMultipart, postTicketMultipart } from '@test/support/support-attachments';
import { postTicket } from '@test/support/support-tickets';

const PNG_IEND_BYTES = 12;

function crc32Of(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 1) !== 0 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function padPngToBytes(png: Buffer, targetBytes: number): Buffer {
  const payloadBytes = targetBytes - png.byteLength - 12;
  const header = Buffer.from('tEXtpad\0', 'ascii');
  const data = Buffer.concat([Buffer.from('pad\0', 'ascii'), Buffer.alloc(payloadBytes - 4, 0x61)]);
  const body = Buffer.concat([header.subarray(0, 4), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.byteLength, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32Of(body), 0);
  const split = png.byteLength - PNG_IEND_BYTES;
  return Buffer.concat([png.subarray(0, split), length, body, crc, png.subarray(split)]);
}

describe('Support ticket photo attachments max multipart and field rules (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  const memoryStorage = createMemoryStorageGateway();
  const getRoute = jest.fn();

  beforeAll(async () => {
    app = await createTestApp([
      { token: StorageGateway, useValue: memoryStorage.gateway },
      { token: OsrmService, useValue: { getRoute } },
    ]);
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    memoryStorage.reset();
    await resetServiceArea(db, getRoute);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should accept maximum valid creation fields with 3 exact 5 MiB photos and clean duplicate-open conflict', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '1');
    const [orderId] = await placeOrders(app, client.cookies, 1);
    const fiveMibPng = padPngToBytes(await createSolidPng(8, 8), MEDIA_IMAGE_MAX_BYTES);
    expect(fiveMibPng.byteLength).toBe(MEDIA_IMAGE_MAX_BYTES);

    const created = await postTicketMultipart(
      app,
      client.cookies,
      {
        topic: 'other',
        subject: 'Повреждённая посылка',
        orderId: String(orderId),
        message: 'Три максимума',
      },
      [1, 2, 3].map((i) => ({ buffer: fiveMibPng, filename: `max-${i}.png` })),
    ).expect(HttpStatus.CREATED);

    const ticketId = created.body.id as number;
    expect(created.body.lastMessage.attachmentCount).toBe(3);
    expect(memoryStorage.objects.size).toBe(3);

    const maxReply = await postAuthorMessageMultipart(
      app,
      client.cookies,
      ticketId,
      'Повторно три максимума',
      [1, 2, 3].map((i) => ({ buffer: fiveMibPng, filename: `reply-${i}.png` })),
    ).expect(HttpStatus.CREATED);
    expect(maxReply.body.message.attachments).toHaveLength(3);
    expect(memoryStorage.objects.size).toBe(6);

    const dup = await postTicketMultipart(
      app,
      client.cookies,
      { topic: 'payment', orderId: String(orderId) },
      [{ buffer: fiveMibPng, filename: 'dup.png' }],
    ).expect(HttpStatus.CONFLICT);
    expect(dup.body.code).toBe(SUPPORT_ERROR_CODE.TICKET_ALREADY_OPEN);
    expect(memoryStorage.objects.size).toBe(6);
  });

  it('should reject duplicate scalar fields on ticket creation and reply', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '2');
    const png = await createSolidPng(8, 8);
    const dupTopic = await request(app.getHttpServer())
      .post(`/${GLOBAL_PREFIX}/${SUPPORT_ROUTES.BASE}`)
      .set(CSRF_HEADER_NAME, CSRF_HEADER_VALUE)
      .set(COOKIE_HEADER, client.cookies)
      .attach(SUPPORT_ATTACHMENT_FILE_FIELD, png, '1.png')
      .field('topic', 'payment')
      .field('topic', 'account');
    expect(dupTopic.status).toBe(HttpStatus.BAD_REQUEST);

    const open = await postTicket(app, client.cookies, {
      topic: 'account',
      message: 'Начало',
    }).expect(HttpStatus.CREATED);
    const dupText = await request(app.getHttpServer())
      .post(`/${GLOBAL_PREFIX}/${SUPPORT_ROUTES.BASE}/${open.body.id}/messages`)
      .set(CSRF_HEADER_NAME, CSRF_HEADER_VALUE)
      .set(COOKIE_HEADER, client.cookies)
      .attach(SUPPORT_ATTACHMENT_FILE_FIELD, png, '2.png')
      .field('text', 'раз')
      .field('text', 'два');
    expect(dupText.status).toBe(HttpStatus.BAD_REQUEST);
    expect(memoryStorage.objects.size).toBe(0);
  });
});
