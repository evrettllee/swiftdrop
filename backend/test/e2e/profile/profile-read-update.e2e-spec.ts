import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ROLE, ROLE_NAMES, type RoleName } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { users } from '@/database/schema';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { ADMIN_ROUTES } from '@/modules/admin/constants/admin-users.constants';
import { createAdmin } from '@test/support/admin';
import { createTestApp } from '@test/support/app';
import { COOKIE_HEADER, getAuth } from '@test/support/auth';
import { resetTestData } from '@test/support/database';
import { patchApi, sortedStatuses } from '@test/support/http';
import { mailGatewayOf } from '@test/support/mail';
import { createRoleSession, getProfile, patchProfile } from '@test/support/profile';

describe('Self-service profile read and update (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetTestData(db);
    mailGatewayOf(app).clearSentMails();
  });

  afterAll(async () => {
    await app.close();
  });

  it.each<RoleName>(ROLE_NAMES)(
    'should read and update safe profile fields for %s and keep AuthUser in sync',
    async (role) => {
      const session = await createRoleSession(app, db, role);

      const initial = await getProfile(app, session.cookies).expect(HttpStatus.OK);
      expect(initial.body).toMatchObject({
        userId: session.userId,
        email: session.email,
        phone: session.phone,
        role,
        emailVerified: true,
        hasPassword: true,
        oauthProviders: [],
        pendingEmailChange: null,
      });
      expect(initial.body).not.toHaveProperty('passwordHash');
      expect(initial.body).not.toHaveProperty('isBlocked');

      const nextPhone = `+37544${String(session.userId).padStart(7, '9')}`;
      const updated = await patchProfile(app, session.cookies)
        .send({ firstName: ' Алексей ', lastName: ' Смирнов ', phone: nextPhone })
        .expect(HttpStatus.OK);
      expect(updated.body).toMatchObject({
        userId: session.userId,
        firstName: 'Алексей',
        lastName: 'Смирнов',
        phone: nextPhone,
        role,
      });

      await getAuth(app, AUTH_ROUTES.ME)
        .set(COOKIE_HEADER, session.cookies)
        .expect(HttpStatus.OK)
        .expect(({ body }) =>
          expect(body).toMatchObject({
            firstName: 'Алексей',
            lastName: 'Смирнов',
            phone: nextPhone,
          }),
        );
    },
  );

  it('should reject unauthenticated, invalid, extra-field, duplicate-phone, blocked, and deleted profile requests', async () => {
    await getProfile(app).expect(HttpStatus.UNAUTHORIZED);
    await patchProfile(app).send({ firstName: 'Тест' }).expect(HttpStatus.UNAUTHORIZED);

    const userA = await createRoleSession(app, db, ROLE.CLIENT, '1');
    const userB = await createRoleSession(app, db, ROLE.CLIENT, '2');

    await patchProfile(app, userA.cookies).send({}).expect(HttpStatus.BAD_REQUEST);
    await patchProfile(app, userA.cookies)
      .send({ role: ROLE.ADMIN })
      .expect(HttpStatus.BAD_REQUEST);
    await patchProfile(app, userA.cookies)
      .send({ userId: userB.userId })
      .expect(HttpStatus.BAD_REQUEST);
    await patchProfile(app, userA.cookies)
      .send({ email: 'new@example.com' })
      .expect(HttpStatus.BAD_REQUEST);
    await patchProfile(app, userA.cookies)
      .send({ isBlocked: false })
      .expect(HttpStatus.BAD_REQUEST);
    await patchProfile(app, userA.cookies).send({ phone: userB.phone }).expect(HttpStatus.CONFLICT);

    await db.update(users).set({ isBlocked: true }).where(eq(users.userId, userA.userId));
    await getProfile(app, userA.cookies).expect(HttpStatus.UNAUTHORIZED);
    await patchProfile(app, userA.cookies)
      .send({ firstName: 'Blocked' })
      .expect(HttpStatus.UNAUTHORIZED);

    await db
      .update(users)
      .set({ isBlocked: false, deletedAt: new Date() })
      .where(eq(users.userId, userA.userId));
    await getProfile(app, userA.cookies).expect(HttpStatus.UNAUTHORIZED);
    await patchProfile(app, userA.cookies)
      .send({ firstName: 'Deleted' })
      .expect(HttpStatus.UNAUTHORIZED);
  });

  it('should serialize concurrent self-service and admin staff profile updates cleanly', async () => {
    const adminCookies = await createAdmin(app, db);
    const courier = await createRoleSession(app, db, ROLE.COURIER, '9');

    const responses = await Promise.all([
      patchProfile(app, courier.cookies).send({ firstName: 'Пётр' }),
      patchApi(app, `${ADMIN_ROUTES.BASE}/${ADMIN_ROUTES.USERS}/${courier.userId}`)
        .set(COOKIE_HEADER, adminCookies)
        .send({ lastName: 'Козлов' }),
    ]);

    expect(sortedStatuses(responses)).toEqual([HttpStatus.OK, HttpStatus.OK]);
    const finalProfile = await getProfile(app, courier.cookies).expect(HttpStatus.OK);
    expect(finalProfile.body).toMatchObject({ firstName: 'Пётр', lastName: 'Козлов' });
  });
});
