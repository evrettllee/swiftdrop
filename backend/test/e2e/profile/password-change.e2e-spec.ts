import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ROLE, ROLE_NAMES, type RoleName } from '@/common/enums/role.enum';
import { TOKEN_KIND } from '@/common/enums/token-kind.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { passwordResetTokens } from '@/database/schema';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { PasswordRecoveryService } from '@/modules/auth/services/password-recovery.service';
import { PROFILE_ROUTES } from '@/modules/profile/constants/profile.constants';
import { createTestApp } from '@test/support/app';
import {
  COOKIE_HEADER,
  getAuth,
  postAuth,
  sessionCookieHeader,
  validRegistration,
} from '@test/support/auth';
import { resetTestData } from '@test/support/database';
import { mailGatewayOf } from '@test/support/mail';
import { createRoleSession, getProfile, postProfile } from '@test/support/profile';
import { createOAuthClientSession } from '@test/support/reauth';
import { connectAppSocket, listenTestApp, waitForDisconnect } from '@test/support/sockets';

describe('Self-service password change (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let baseUrl: string;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DRIZZLE);
    baseUrl = await listenTestApp(app);
  });

  beforeEach(async () => {
    await resetTestData(db);
    mailGatewayOf(app).clearSentMails();
  });

  afterAll(async () => {
    await app.close();
  });

  it.each<RoleName>(ROLE_NAMES)(
    'should change password for %s, invalidate prior tokens and sockets, and issue fresh cookies',
    async (role) => {
      const session = await createRoleSession(app, db, role);
      if (role === ROLE.CLIENT) {
        await postAuth(app, AUTH_ROUTES.FORGOT_PASSWORD)
          .send({ email: session.email })
          .expect(HttpStatus.OK);
        await app.get(PasswordRecoveryService).waitForIdle();
      }
      const oldSocket = await connectAppSocket(baseUrl, session.cookies);
      const disconnected = waitForDisconnect(oldSocket);

      const newPassword = 'NewPassword2!';
      const changeRes = await postProfile(app, PROFILE_ROUTES.PASSWORD_CHANGE, session.cookies)
        .send({ currentPassword: validRegistration.password, newPassword })
        .expect(HttpStatus.OK);
      const freshCookies = sessionCookieHeader(changeRes);

      await disconnected;
      await getAuth(app, AUTH_ROUTES.ME)
        .set(COOKIE_HEADER, session.cookies)
        .expect(HttpStatus.UNAUTHORIZED);
      await postAuth(app, AUTH_ROUTES.REFRESH)
        .set(COOKIE_HEADER, session.cookies)
        .expect(HttpStatus.UNAUTHORIZED);

      if (role === ROLE.CLIENT) {
        const resets = await db
          .select()
          .from(passwordResetTokens)
          .where(eq(passwordResetTokens.userId, session.userId));
        expect(
          resets.filter((t) => t.kind === TOKEN_KIND.RECOVERY).every((t) => t.usedAt !== null),
        ).toBe(true);
      }

      await postAuth(app, AUTH_ROUTES.LOGIN)
        .send({ email: session.email, password: validRegistration.password })
        .expect(HttpStatus.UNAUTHORIZED);
      await postAuth(app, AUTH_ROUTES.LOGIN)
        .send({ email: session.email, password: newPassword })
        .expect(HttpStatus.OK);

      const profileRes = await getProfile(app, freshCookies).expect(HttpStatus.OK);
      expect(profileRes.body.hasPassword).toBe(true);
    },
  );

  it('should reject wrong password, weak or unchanged password, OAuth-only account, and serialize concurrent updates', async () => {
    const session = await createRoleSession(app, db, ROLE.MANAGER, 'sec');

    await postProfile(app, PROFILE_ROUTES.PASSWORD_CHANGE, session.cookies)
      .send({ currentPassword: 'WrongPassword1!', newPassword: 'NewPassword2!' })
      .expect(HttpStatus.FORBIDDEN);
    await postProfile(app, PROFILE_ROUTES.PASSWORD_CHANGE, session.cookies)
      .send({ currentPassword: validRegistration.password, newPassword: 'short' })
      .expect(HttpStatus.BAD_REQUEST);
    await postProfile(app, PROFILE_ROUTES.PASSWORD_CHANGE, session.cookies)
      .send({
        currentPassword: validRegistration.password,
        newPassword: validRegistration.password,
      })
      .expect(HttpStatus.BAD_REQUEST);

    const oauthSession = await createOAuthClientSession(app);
    await postProfile(app, PROFILE_ROUTES.PASSWORD_CHANGE, oauthSession.cookies)
      .send({ currentPassword: validRegistration.password, newPassword: 'NewPassword2!' })
      .expect(HttpStatus.BAD_REQUEST);

    const [first, second] = await Promise.all([
      postProfile(app, PROFILE_ROUTES.PASSWORD_CHANGE, session.cookies).send({
        currentPassword: validRegistration.password,
        newPassword: 'ConcurrentPass2!',
      }),
      postProfile(app, PROFILE_ROUTES.PASSWORD_CHANGE, session.cookies).send({
        currentPassword: validRegistration.password,
        newPassword: 'ConcurrentPass3!',
      }),
    ]);

    expect([first.status, second.status].sort((a, b) => a - b)).toEqual([
      HttpStatus.OK,
      HttpStatus.FORBIDDEN,
    ]);
  });
});
