import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { CSRF_HEADER_NAME, CSRF_HEADER_VALUE } from '@/common/constants/csrf.constants';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { StorageGateway } from '@/integrations/storage/contracts/storage.gateway';
import {
  CHAT_ATTACHMENT_FILE_FIELD,
  CHAT_IMAGE_MAX_BYTES,
} from '@/modules/chat/constants/chat.constants';
import { createAdmin } from '@test/support/admin';
import { createTestApp } from '@test/support/app';
import { COOKIE_HEADER, registerUser } from '@test/support/auth';
import { createAnimatedWebpFixture, createApngFixture } from '@test/support/chat-animated-images';
import {
  attachmentsPath,
  uploadChatAttachment,
  uploadChatAttachments,
} from '@test/support/chat-attachments';
import { createSolidPng } from '@test/support/chat-images';
import {
  assignCourier,
  countOrderMessages,
  placeConfirmedOrder,
  sendChatMessage,
} from '@test/support/chat';
import { createManager } from '@test/support/manager';
import { type Cookies, SECOND_CLIENT, setOrderStatus } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';

describe('Chat attachments auth, CSRF, and multipart limits (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let clientCookies: Cookies;
  let outsiderCookies: Cookies;
  let orderId: number;
  const getRoute = jest.fn();
  const uploadStream = jest.fn();
  const gatewayMock = {
    isConfigured: () => true,
    ensureBucket: jest.fn().mockResolvedValue(undefined),
    uploadStream,
    headObject: jest.fn(),
    getObjectStream: jest.fn(),
    getSignedDownloadUrl: jest.fn(),
    deleteObject: jest.fn().mockResolvedValue(undefined),
  };

  beforeAll(async () => {
    app = await createTestApp([
      { token: OsrmService, useValue: { getRoute } },
      { token: StorageGateway, useValue: gatewayMock },
    ]);
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    uploadStream.mockReset();
    await resetServiceArea(db, getRoute);
    ({ cookies: clientCookies } = await registerUser(app));
    ({ cookies: outsiderCookies } = await registerUser(app, SECOND_CLIENT));
    orderId = await placeConfirmedOrder(app, db, clientCookies);
    await assignCourier(app, db, orderId);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should enforce auth, CSRF, participant isolation, and writable state', async () => {
    const png = await createSolidPng(8, 8);
    const adminCookies = await createAdmin(app, db);
    const managerCookies = await createManager(app, db);
    const server = app.getHttpServer();

    await request(server)
      .post(attachmentsPath(orderId))
      .set(CSRF_HEADER_NAME, CSRF_HEADER_VALUE)
      .attach(CHAT_ATTACHMENT_FILE_FIELD, png, 'a.png')
      .expect(HttpStatus.UNAUTHORIZED);
    await request(server)
      .post(attachmentsPath(orderId))
      .set(COOKIE_HEADER, clientCookies)
      .attach(CHAT_ATTACHMENT_FILE_FIELD, png, 'a.png')
      .expect(HttpStatus.FORBIDDEN);

    for (const staffCookies of [adminCookies, managerCookies]) {
      await uploadChatAttachment(app, staffCookies, orderId, png, 'a.png').expect(
        HttpStatus.FORBIDDEN,
      );
    }
    await uploadChatAttachment(app, outsiderCookies, orderId, png, 'a.png').expect(
      HttpStatus.NOT_FOUND,
    );

    await setOrderStatus(db, orderId, ORDER_STATUS.DELIVERED);
    await uploadChatAttachment(app, clientCookies, orderId, png, 'a.png').expect(
      HttpStatus.CONFLICT,
    );
    expect(uploadStream).not.toHaveBeenCalled();
  });

  it('should enforce multipart limits, reject APNG, animated WebP, SVG, and mixed invalid batches', async () => {
    const png = await createSolidPng(8, 8);
    await sendChatMessage(app, clientCookies, orderId, { content: '   ' }).expect(
      HttpStatus.BAD_REQUEST,
    );
    await uploadChatAttachment(
      app,
      clientCookies,
      orderId,
      png,
      'a.png',
      undefined,
      'photo',
    ).expect(HttpStatus.BAD_REQUEST);
    await request(app.getHttpServer())
      .post(attachmentsPath(orderId))
      .set(CSRF_HEADER_NAME, CSRF_HEADER_VALUE)
      .set(COOKIE_HEADER, clientCookies)
      .field('attachmentUrl', 'injected-key')
      .attach(CHAT_ATTACHMENT_FILE_FIELD, png, 'a.png')
      .expect(HttpStatus.BAD_REQUEST);

    await uploadChatAttachments(
      app,
      clientCookies,
      orderId,
      Array.from({ length: 6 }, (_, index) => ({ buffer: png, filename: `${index}.png` })),
    ).expect(HttpStatus.BAD_REQUEST);
    await uploadChatAttachments(app, clientCookies, orderId, [
      { buffer: png, filename: 'valid.png' },
      { buffer: await createApngFixture(), filename: 'anim.png' },
    ]).expect(HttpStatus.UNSUPPORTED_MEDIA_TYPE);
    expect(uploadStream).not.toHaveBeenCalled();

    const rejectedUploads: Array<[Buffer, string, HttpStatus]> = [
      [
        Buffer.concat([png, Buffer.alloc(CHAT_IMAGE_MAX_BYTES)]),
        'huge.png',
        HttpStatus.PAYLOAD_TOO_LARGE,
      ],
      [await createApngFixture(), 'anim.png', HttpStatus.UNSUPPORTED_MEDIA_TYPE],
      [await createAnimatedWebpFixture(), 'anim.webp', HttpStatus.UNSUPPORTED_MEDIA_TYPE],
      [Buffer.from('<svg></svg>'), 'evil.jpg', HttpStatus.UNSUPPORTED_MEDIA_TYPE],
    ];
    for (const [buffer, filename, expectedStatus] of rejectedUploads) {
      await uploadChatAttachment(app, clientCookies, orderId, buffer, filename).expect(
        expectedStatus,
      );
    }
    expect(await countOrderMessages(db, orderId)).toBe(0);
  });
});
