import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { ROLE, ROLE_NAMES, type RoleName } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { users } from '@/database/schema';
import { StorageGateway } from '@/integrations/storage/contracts/storage.gateway';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { createAdmin } from '@test/support/admin';
import { postRole } from '@test/support/admin-staff';
import { createTestApp } from '@test/support/app';
import { COOKIE_HEADER, getAuth, postAuth, validRegistration } from '@test/support/auth';
import { createOrientationFixtureJpeg } from '@test/support/chat-images';
import { resetTestData } from '@test/support/database';
import { createRoleSession, getProfile } from '@test/support/profile';
import {
  createCourierWithProfile,
  createMemoryStorageGateway,
  createTransparentPng,
  deleteOwnAvatar,
  findUserAvatarRow,
  getManagerCourierAvatar,
  getOwnAvatar,
  uploadOwnAvatar,
} from '@test/support/profile-avatars';

describe('Profile avatars lifecycle and role continuity (e2e)', () => {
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

  it.each<RoleName>(ROLE_NAMES)(
    'should upload, replace, stream, sync auth responses, and remove avatar for %s',
    async (role) => {
      const session = await createRoleSession(app, db, role);
      const initial = await getProfile(app, session.cookies).expect(HttpStatus.OK);
      expect(initial.body.avatarUrl).toBeNull();
      await getOwnAvatar(app, session.cookies).expect(HttpStatus.NOT_FOUND);

      const first = await uploadOwnAvatar(
        app,
        session.cookies,
        await createOrientationFixtureJpeg(),
        'photo.jpg',
      ).expect(HttpStatus.OK);
      expect(first.body.avatarUrl).toMatch(/^\/api\/profile\/avatar\?v=\d+$/);

      const authMe = await getAuth(app, AUTH_ROUTES.ME)
        .set(COOKIE_HEADER, session.cookies)
        .expect(HttpStatus.OK);
      expect(authMe.body.avatarUrl).toBe(first.body.avatarUrl);

      const login = await postAuth(app, AUTH_ROUTES.LOGIN)
        .send({ email: session.email, password: validRegistration.password })
        .expect(HttpStatus.OK);
      expect(login.body.user.avatarUrl).toBe(first.body.avatarUrl);

      const refreshed = await postAuth(app, AUTH_ROUTES.REFRESH)
        .set(COOKIE_HEADER, session.cookies)
        .expect(HttpStatus.OK);
      expect(refreshed.body.user.avatarUrl).toBe(first.body.avatarUrl);

      const firstRow = await findUserAvatarRow(db, session.userId);
      expect(firstRow?.objectKey).toMatch(/^avatars\//);

      const streamRes = await getOwnAvatar(app, session.cookies).buffer(true).expect(HttpStatus.OK);
      expect(streamRes.headers['cache-control']).toBe('private, no-store');
      expect(streamRes.headers['x-content-type-options']).toBe('nosniff');
      expect(streamRes.headers['content-type']).toContain('image/webp');
      expect(streamRes.headers['content-disposition']).toBe('inline; filename="avatar.webp"');

      const firstMeta = await sharp(streamRes.body as Buffer).metadata();
      expect(firstMeta).toMatchObject({ format: 'webp', width: 512, height: 512 });
      expect(
        [firstMeta.orientation, firstMeta.exif, firstMeta.xmp].every((v) => v === undefined),
      ).toBe(true);

      await new Promise((resolve) => setTimeout(resolve, 15));
      const replaced = await uploadOwnAvatar(
        app,
        session.cookies,
        await createTransparentPng(64, 48),
        'alpha.png',
      ).expect(HttpStatus.OK);
      expect(replaced.body.avatarUrl).not.toBe(first.body.avatarUrl);
      expect(memoryStorage.objects.has(firstRow!.objectKey)).toBe(false);
      const secondMeta = await sharp(
        (await getOwnAvatar(app, session.cookies).buffer(true).expect(HttpStatus.OK))
          .body as Buffer,
      ).metadata();
      expect(secondMeta).toMatchObject({ format: 'webp', width: 512, height: 512, hasAlpha: true });

      const removed = await deleteOwnAvatar(app, session.cookies).expect(HttpStatus.OK);
      expect(removed.body.avatarUrl).toBeNull();
      expect(memoryStorage.objects.size).toBe(0);
      await deleteOwnAvatar(app, session.cookies).expect(HttpStatus.OK);
      await getOwnAvatar(app, session.cookies).expect(HttpStatus.NOT_FOUND);
    },
  );

  it('should preserve user avatar across courier-manager role switches and guard blocked/deleted access', async () => {
    const admin = await createAdmin(app, db);
    const courier = await createCourierWithProfile(app, db, '7');
    const manager = await createRoleSession(app, db, ROLE.MANAGER, '8');
    await uploadOwnAvatar(app, courier.cookies, await createTransparentPng(16, 16)).expect(
      HttpStatus.OK,
    );

    await getManagerCourierAvatar(app, manager.cookies, courier.courierProfileId).expect(
      HttpStatus.OK,
    );
    await postRole(app, admin, courier.userId, { role: ROLE.MANAGER }).expect(HttpStatus.OK);

    const switchedLogin = await postAuth(app, AUTH_ROUTES.LOGIN)
      .send({ email: courier.email, password: validRegistration.password })
      .expect(HttpStatus.OK);
    expect(switchedLogin.body.user.avatarUrl).toMatch(/^\/api\/profile\/avatar\?v=\d+$/);
    await getManagerCourierAvatar(app, manager.cookies, courier.courierProfileId).expect(
      HttpStatus.NOT_FOUND,
    );

    await postRole(app, admin, courier.userId, { role: ROLE.COURIER }).expect(HttpStatus.OK);
    await getManagerCourierAvatar(app, manager.cookies, courier.courierProfileId).expect(
      HttpStatus.OK,
    );

    await uploadOwnAvatar(
      app,
      courier.cookies,
      await createTransparentPng(8, 8),
      'x.png',
      'file',
      false,
    ).expect(HttpStatus.FORBIDDEN);
    await deleteOwnAvatar(app, courier.cookies, false).expect(HttpStatus.FORBIDDEN);

    await db.update(users).set({ isBlocked: true }).where(eq(users.userId, courier.userId));
    await getOwnAvatar(app, courier.cookies).expect(HttpStatus.UNAUTHORIZED);
    await deleteOwnAvatar(app, courier.cookies).expect(HttpStatus.UNAUTHORIZED);
    await uploadOwnAvatar(app, courier.cookies, await createTransparentPng(8, 8)).expect(
      HttpStatus.UNAUTHORIZED,
    );
  });
});
