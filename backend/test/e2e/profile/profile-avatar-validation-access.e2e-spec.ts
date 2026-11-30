import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { MEDIA_IMAGE_MAX_BYTES } from '@/integrations/media/constants/media.constants';
import { StorageGateway } from '@/integrations/storage/contracts/storage.gateway';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import { createAnimatedWebpFixture, createApngFixture } from '@test/support/chat-animated-images';
import { createSolidPng } from '@test/support/chat-images';
import { resetTestData } from '@test/support/database';
import { createRoleSession } from '@test/support/profile';
import {
  createMemoryStorageGateway,
  createTransparentPng,
  findUserAvatarRow,
  getOwnAvatar,
  uploadOwnAvatar,
} from '@test/support/profile-avatars';

describe('Profile avatars validation and concurrency (e2e)', () => {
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

  it('should reject invalid formats, animated images, extra multipart fields, and oversized payloads', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '1');
    const heic = Buffer.from('\x00\x00\x00\x18ftypheic\x00\x00\x00\x00heic');

    await uploadOwnAvatar(app, null, await createSolidPng(8, 8)).expect(HttpStatus.UNAUTHORIZED);
    await getOwnAvatar(app, null).expect(HttpStatus.UNAUTHORIZED);
    await uploadOwnAvatar(app, client.cookies, Buffer.from('<svg/>'), 'x.svg').expect(
      HttpStatus.UNSUPPORTED_MEDIA_TYPE,
    );
    await uploadOwnAvatar(app, client.cookies, heic, 'x.heic').expect(
      HttpStatus.UNSUPPORTED_MEDIA_TYPE,
    );
    await uploadOwnAvatar(app, client.cookies, Buffer.from('plain'), 'x.jpg').expect(
      HttpStatus.UNSUPPORTED_MEDIA_TYPE,
    );
    await uploadOwnAvatar(app, client.cookies, await createApngFixture(), 'anim.png').expect(
      HttpStatus.UNSUPPORTED_MEDIA_TYPE,
    );
    await uploadOwnAvatar(
      app,
      client.cookies,
      await createAnimatedWebpFixture(),
      'anim.webp',
    ).expect(HttpStatus.UNSUPPORTED_MEDIA_TYPE);
    await uploadOwnAvatar(
      app,
      client.cookies,
      await createSolidPng(8, 8),
      'ok.png',
      'wrongField',
    ).expect(HttpStatus.BAD_REQUEST);
    await uploadOwnAvatar(app, client.cookies, await createSolidPng(8, 8), 'extra.png')
      .field('caption', 'unexpected')
      .expect(HttpStatus.BAD_REQUEST);
    await uploadOwnAvatar(
      app,
      client.cookies,
      Buffer.alloc(MEDIA_IMAGE_MAX_BYTES + 1, 0xff),
      'huge.jpg',
    ).expect(HttpStatus.PAYLOAD_TOO_LARGE);
    expect(memoryStorage.objects.size).toBe(0);
  });

  it('should keep DB and storage consistent under concurrent avatar uploads', async () => {
    const client = await registerUser(app);
    const [raceA, raceB] = await Promise.all([
      uploadOwnAvatar(app, client.cookies, await createTransparentPng(16, 16), 'a.png'),
      uploadOwnAvatar(app, client.cookies, await createTransparentPng(24, 24), 'b.png'),
    ]);

    expect(
      [raceA.status, raceB.status].every((s) => s === HttpStatus.OK || s === HttpStatus.CONFLICT),
    ).toBe(true);
    const surviving = await findUserAvatarRow(db, client.body.user.userId);
    expect(surviving).not.toBeNull();
    expect(memoryStorage.objects.has(surviving!.objectKey)).toBe(true);
    expect(memoryStorage.objects.size).toBe(1);
  });
});
