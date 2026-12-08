import './setup-storage-env';
import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { userAvatars } from '@/database/schema';
import { StorageObjectNotFoundError } from '@/integrations/storage/errors/storage.error';
import { StorageService } from '@/integrations/storage/services/storage.service';
import { UserAvatarsService } from '@/modules/users/services/user-avatars.service';
import { createAdmin } from '@test/support/admin';
import { deleteAdminUser } from '@test/support/admin-access';
import { createTestApp } from '@test/support/app';
import { createOrientationFixtureJpeg } from '@test/support/chat-images';
import { resetTestData } from '@test/support/database';
import { createRoleSession } from '@test/support/profile';
import {
  createCourierWithProfile,
  createTransparentPng,
  deleteOwnAvatar,
  findUserAvatarRow,
  getAdminUserAvatar,
  getManagerCourierAvatar,
  getOwnAvatar,
  uploadOwnAvatar,
} from '@test/support/profile-avatars';
import { listenTestApp } from '@test/support/sockets';
import { ensureStorageTestEnv } from './storage-test-helpers';

describe('Profile avatars private RustFS lifecycle (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let storage: StorageService;
  let userAvatarsService: UserAvatarsService;
  let storageEndpoint: string;
  let storageBucket: string;
  const createdKeys: string[] = [];

  beforeAll(async () => {
    ({ endpoint: storageEndpoint, bucket: storageBucket } = ensureStorageTestEnv());
    app = await createTestApp();
    db = app.get<Database>(DRIZZLE);
    storage = app.get(StorageService);
    userAvatarsService = app.get(UserAvatarsService);
    await listenTestApp(app);
  });

  beforeEach(async () => {
    await resetTestData(db);
  });

  afterAll(async () => {
    await Promise.all(createdKeys.map((k) => storage.deleteObjectSafely(k, 'after_all')));
    await app.close();
  });

  it('should store normalized 512x512 WebP privately in RustFS, stream across roles, replace, and delete', async () => {
    const admin = await createAdmin(app, db);
    const manager = await createRoleSession(app, db, ROLE.MANAGER, '1');
    const courier = await createCourierWithProfile(app, db, '2');

    const firstRes = await uploadOwnAvatar(
      app,
      courier.cookies,
      await createOrientationFixtureJpeg(),
      'avatar.jpg',
    ).expect(HttpStatus.OK);
    expect(firstRes.body.avatarUrl).toMatch(/^\/api\/profile\/avatar\?v=\d+$/);

    const firstRow = await findUserAvatarRow(db, courier.userId);
    expect(firstRow?.objectKey).toMatch(/^avatars\/\d{4}\/\d{2}\/.+\.webp$/);
    createdKeys.push(firstRow!.objectKey);

    const directS3 = await fetch(`${storageEndpoint}/${storageBucket}/${firstRow!.objectKey}`);
    expect(directS3.status).toBe(HttpStatus.FORBIDDEN);

    for (const fetchAvatar of [
      () => getOwnAvatar(app, courier.cookies),
      () => getManagerCourierAvatar(app, manager.cookies, courier.courierProfileId),
      () => getAdminUserAvatar(app, admin, courier.userId),
    ]) {
      const res = await fetchAvatar().buffer(true).expect(HttpStatus.OK);
      expect(res.headers['cache-control']).toBe('private, no-store');
      expect(res.headers['vary']).toBe('Cookie');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['content-disposition']).toMatch(/^inline;/);
      const meta = await sharp(res.body as Buffer).metadata();
      expect(meta).toMatchObject({ format: 'webp', width: 512, height: 512 });
      expect([meta.orientation, meta.exif, meta.xmp].every((v) => v === undefined)).toBe(true);
    }

    await uploadOwnAvatar(app, courier.cookies, await createTransparentPng(32, 32)).expect(
      HttpStatus.OK,
    );
    const secondRow = await findUserAvatarRow(db, courier.userId);
    createdKeys.push(secondRow!.objectKey);
    expect(secondRow!.objectKey).not.toBe(firstRow!.objectKey);
    await expect(storage.headObject(firstRow!.objectKey)).rejects.toThrow(
      StorageObjectNotFoundError,
    );

    await deleteOwnAvatar(app, courier.cookies).expect(HttpStatus.OK);
    await expect(storage.headObject(secondRow!.objectKey)).rejects.toThrow(
      StorageObjectNotFoundError,
    );
    await deleteOwnAvatar(app, courier.cookies).expect(HttpStatus.OK);
  });

  it('should delete RustFS object on anonymization and clean up newly uploaded object on DB failure', async () => {
    const admin = await createAdmin(app, db);
    const client = await createRoleSession(app, db, ROLE.CLIENT, '3');

    await uploadOwnAvatar(app, client.cookies, await createTransparentPng(16, 16)).expect(
      HttpStatus.OK,
    );
    const row = await findUserAvatarRow(db, client.userId);
    createdKeys.push(row!.objectKey);

    await deleteAdminUser(app, admin, client.userId).expect(HttpStatus.OK);
    expect(
      await db.select().from(userAvatars).where(eq(userAvatars.userId, client.userId)),
    ).toEqual([]);
    await expect(storage.headObject(row!.objectKey)).rejects.toThrow(StorageObjectNotFoundError);

    const secondClient = await createRoleSession(app, db, ROLE.CLIENT, '4');
    const uploadSpy = jest.spyOn(storage, 'uploadStream');
    jest
      .spyOn(userAvatarsService, 'upsertInTx')
      .mockRejectedValueOnce(new Error('forced tx error'));

    await uploadOwnAvatar(app, secondClient.cookies, await createTransparentPng(16, 16)).expect(
      HttpStatus.INTERNAL_SERVER_ERROR,
    );
    const uploadedMeta = await uploadSpy.mock.results[0]?.value;
    createdKeys.push(uploadedMeta.key);
    await expect(storage.headObject(uploadedMeta.key)).rejects.toThrow(StorageObjectNotFoundError);
  });
});
