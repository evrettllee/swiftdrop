import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { CSRF_HEADER_NAME, CSRF_HEADER_VALUE } from '@/common/constants/csrf.constants';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { StorageGateway } from '@/integrations/storage/contracts/storage.gateway';
import { CHAT_IMAGE_MAX_BYTES } from '@/modules/chat/constants/chat.constants';
import { createAdmin } from '@test/support/admin';
import { createTestApp } from '@test/support/app';
import { COOKIE_HEADER, registerUser } from '@test/support/auth';
import { createAnimatedWebpFixture, createApngFixture } from '@test/support/chat-animated-images';
import { attachmentsPath, uploadChatAttachment } from '@test/support/chat-attachments';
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

  it('should enforce authentication, CSRF, participant isolation, and writable order state', async () => {
    const png = await createSolidPng(8, 8);
    const adminCookies = await createAdmin(app, db);
    const managerCookies = await createManager(app, db);

    await request(app.getHttpServer())
      .post(attachmentsPath(orderId))
      .set(CSRF_HEADER_NAME, CSRF_HEADER_VALUE)
      .attach('file', png, 'a.png')
      .expect(HttpStatus.UNAUTHORIZED);

    await request(app.getHttpServer())
      .post(attachmentsPath(orderId))
      .set(COOKIE_HEADER, clientCookies)
      .attach('file', png, 'a.png')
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

  it('should enforce multipart limits, reject APNG, animated WebP, SVG, and keep text validation strict', async () => {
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
      .attach('file', png, 'a.png')
      .expect(HttpStatus.BAD_REQUEST);

    await request(app.getHttpServer())
      .post(attachmentsPath(orderId))
      .set(CSRF_HEADER_NAME, CSRF_HEADER_VALUE)
      .set(COOKIE_HEADER, clientCookies)
      .attach('file', png, '1.png')
      .attach('file', png, '2.png')
      .expect(HttpStatus.BAD_REQUEST);

    await uploadChatAttachment(
      app,
      clientCookies,
      orderId,
      Buffer.concat([png, Buffer.alloc(CHAT_IMAGE_MAX_BYTES)]),
      'huge.png',
    ).expect(HttpStatus.PAYLOAD_TOO_LARGE);

    await uploadChatAttachment(
      app,
      clientCookies,
      orderId,
      await createApngFixture(),
      'anim.png',
    ).expect(HttpStatus.UNSUPPORTED_MEDIA_TYPE);
    await uploadChatAttachment(
      app,
      clientCookies,
      orderId,
      await createAnimatedWebpFixture(),
      'anim.webp',
    ).expect(HttpStatus.UNSUPPORTED_MEDIA_TYPE);
    await uploadChatAttachment(
      app,
      clientCookies,
      orderId,
      Buffer.from('<svg></svg>'),
      'evil.jpg',
    ).expect(HttpStatus.UNSUPPORTED_MEDIA_TYPE);
    expect(await countOrderMessages(db, orderId)).toBe(0);
  });
});
