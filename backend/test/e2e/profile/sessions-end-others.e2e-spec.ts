import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { OAUTH_PROVIDER, type OAuthProvider } from '@/common/enums/oauth-provider.enum';
import { REAUTH_OPERATION } from '@/common/enums/reauth-operation.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { PROFILE_ROUTES } from '@/modules/profile/constants/profile.constants';
import { createTestApp } from '@test/support/app';
import {
  COOKIE_HEADER,
  postAuth,
  sessionCookieHeader,
  validRegistration,
} from '@test/support/auth';
import { resetTestData } from '@test/support/database';
import { createRoleSession, getProfile, postProfile } from '@test/support/profile';
import { createOAuthClientSession, issueIdentityReauthGrant } from '@test/support/reauth';
import { connectAppSocket, listenTestApp, waitForDisconnect } from '@test/support/sockets';

describe('Self-service end other sessions (e2e)', () => {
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
  });

  afterAll(async () => {
    await app.close();
  });

  it('should require password verification for password user and revoke all old sessions and sockets', async () => {
    const first = await createRoleSession(app, db, ROLE.COURIER);
    const secondLogin = await postAuth(app, AUTH_ROUTES.LOGIN)
      .send({ email: first.email, password: validRegistration.password })
      .expect(HttpStatus.OK);
    const secondCookies = sessionCookieHeader(secondLogin);

    const socketA = await connectAppSocket(baseUrl, first.cookies);
    const socketB = await connectAppSocket(baseUrl, secondCookies);
    const disconnectedA = waitForDisconnect(socketA);
    const disconnectedB = waitForDisconnect(socketB);

    await postProfile(app, PROFILE_ROUTES.SESSIONS_END_OTHERS, first.cookies)
      .send({ currentPassword: 'WrongPassword1!' })
      .expect(HttpStatus.FORBIDDEN);

    const endRes = await postProfile(app, PROFILE_ROUTES.SESSIONS_END_OTHERS, first.cookies)
      .send({ currentPassword: validRegistration.password })
      .expect(HttpStatus.OK);
    const freshCookies = sessionCookieHeader(endRes);

    await Promise.all([disconnectedA, disconnectedB]);
    await getProfile(app, first.cookies).expect(HttpStatus.UNAUTHORIZED);
    await getProfile(app, secondCookies).expect(HttpStatus.UNAUTHORIZED);
    await postAuth(app, AUTH_ROUTES.REFRESH)
      .set(COOKIE_HEADER, secondCookies)
      .expect(HttpStatus.UNAUTHORIZED);

    await getProfile(app, freshCookies).expect(HttpStatus.OK);
  });

  it.each<OAuthProvider>([OAUTH_PROVIDER.GOOGLE, OAUTH_PROVIDER.YANDEX])(
    'should require verified-email OTP reauth for %s OAuth-only user and revoke old sessions',
    async (provider) => {
      const oauth = await createOAuthClientSession(app, provider);
      const oldSocket = await connectAppSocket(baseUrl, oauth.cookies);
      const disconnected = waitForDisconnect(oldSocket);

      await postProfile(app, PROFILE_ROUTES.SESSIONS_END_OTHERS, oauth.cookies)
        .send({})
        .expect(HttpStatus.FORBIDDEN);

      const { grantCookie } = await issueIdentityReauthGrant(app, oauth.cookies, oauth.email, {
        operation: REAUTH_OPERATION.END_SESSIONS,
      });

      const res = await postProfile(
        app,
        PROFILE_ROUTES.SESSIONS_END_OTHERS,
        `${oauth.cookies}; ${grantCookie}`,
      )
        .send({})
        .expect(HttpStatus.OK);
      const freshCookies = sessionCookieHeader(res);

      await disconnected;
      await getProfile(app, oauth.cookies).expect(HttpStatus.UNAUTHORIZED);
      await getProfile(app, freshCookies).expect(HttpStatus.OK);
    },
  );
});
