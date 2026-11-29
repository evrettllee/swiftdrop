import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ROLE, ROLE_NAMES, type RoleName } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { userSettings } from '@/database/schema';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { createAdmin } from '@test/support/admin';
import { deleteAdminUser, postBlock } from '@test/support/admin-access';
import { createTestApp } from '@test/support/app';
import { postAuth, sessionCookieHeader, validRegistration } from '@test/support/auth';
import { resetTestData } from '@test/support/database';
import { createRoleSession, getProfile } from '@test/support/profile';
import { getMySettings, patchMySettings } from '@test/support/user-settings';

const EXPECTED_DEFAULTS: Record<RoleName, Record<string, unknown>> = {
  [ROLE.CLIENT]: {
    notifications: { orders: true, payments: true, chat: true, support: true, security: true },
    soundEnabled: true,
  },
  [ROLE.COURIER]: {
    notifications: { orders: true, chat: true, support: true, reviews: true, security: true },
    soundEnabled: true,
  },
  [ROLE.MANAGER]: {
    notifications: { orders: true, support: true, operations: true, security: true },
    soundEnabled: true,
  },
  [ROLE.ADMIN]: {
    notifications: { security: true },
    soundEnabled: true,
  },
};

describe('User settings API access and serialization (e2e)', () => {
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

  it.each<RoleName>(ROLE_NAMES)(
    'should return defaults on GET without writing and allow valid PATCH for %s',
    async (role) => {
      const session = await createRoleSession(app, db, role);

      const initial = await getMySettings(app, session.cookies).expect(HttpStatus.OK);
      expect(initial.body).toEqual(EXPECTED_DEFAULTS[role]);
      expect(initial.body).not.toHaveProperty('userId');
      expect(initial.body).not.toHaveProperty('updatedAt');
      expect(
        await db.select().from(userSettings).where(eq(userSettings.userId, session.userId)),
      ).toHaveLength(0);

      const soundOff = await patchMySettings(app, session.cookies)
        .send({ soundEnabled: false })
        .expect(HttpStatus.OK);
      expect(soundOff.body).toEqual({ ...EXPECTED_DEFAULTS[role], soundEnabled: false });

      const repeated = await patchMySettings(app, session.cookies)
        .send({ soundEnabled: false })
        .expect(HttpStatus.OK);
      expect(repeated.body).toEqual(soundOff.body);

      const profile = await getProfile(app, session.cookies).expect(HttpStatus.OK);
      expect(profile.body).not.toHaveProperty('soundEnabled');
      expect(profile.body).not.toHaveProperty('notifications');
    },
  );

  it('should synchronize updated settings across separate authenticated sessions of the same user', async () => {
    const first = await createRoleSession(app, db, ROLE.CLIENT, '1');
    const secondLogin = await postAuth(app, AUTH_ROUTES.LOGIN)
      .send({ email: first.email, password: validRegistration.password })
      .expect(HttpStatus.OK);
    const secondCookies = sessionCookieHeader(secondLogin);

    await patchMySettings(app, first.cookies)
      .send({ notifications: { orders: false }, soundEnabled: false })
      .expect(HttpStatus.OK);

    const synced = await getMySettings(app, secondCookies).expect(HttpStatus.OK);
    expect(synced.body).toEqual({
      notifications: { orders: false, payments: true, chat: true, support: true, security: true },
      soundEnabled: false,
    });
  });

  it('should reject unauthenticated, unsupported, invalid, blocked, and deleted settings requests', async () => {
    await getMySettings(app).expect(HttpStatus.UNAUTHORIZED);
    await patchMySettings(app).send({ soundEnabled: false }).expect(HttpStatus.UNAUTHORIZED);

    const adminCookies = await createAdmin(app, db);
    const client = await createRoleSession(app, db, ROLE.CLIENT, '1');
    const other = await createRoleSession(app, db, ROLE.CLIENT, '2');

    await patchMySettings(app, client.cookies).send({}).expect(HttpStatus.BAD_REQUEST);
    await patchMySettings(app, client.cookies)
      .send({ notifications: {} })
      .expect(HttpStatus.BAD_REQUEST);
    await patchMySettings(app, client.cookies)
      .send({ theme: 'dark' })
      .expect(HttpStatus.BAD_REQUEST);
    await patchMySettings(app, client.cookies)
      .send({ sidebarCollapsed: true })
      .expect(HttpStatus.BAD_REQUEST);
    await patchMySettings(app, client.cookies)
      .send({ notificationsEnabled: false })
      .expect(HttpStatus.BAD_REQUEST);
    await patchMySettings(app, client.cookies)
      .send({ userId: other.userId, soundEnabled: false })
      .expect(HttpStatus.BAD_REQUEST);
    await patchMySettings(app, client.cookies)
      .send({ soundEnabled: 'false' })
      .expect(HttpStatus.BAD_REQUEST);

    await postBlock(app, adminCookies, client.userId).expect(HttpStatus.OK);
    await getMySettings(app, client.cookies).expect(HttpStatus.UNAUTHORIZED);
    await patchMySettings(app, client.cookies)
      .send({ soundEnabled: false })
      .expect(HttpStatus.UNAUTHORIZED);

    await deleteAdminUser(app, adminCookies, other.userId).expect(HttpStatus.OK);
    await getMySettings(app, other.cookies).expect(HttpStatus.UNAUTHORIZED);
    await patchMySettings(app, other.cookies)
      .send({ soundEnabled: false })
      .expect(HttpStatus.UNAUTHORIZED);
  });
});
