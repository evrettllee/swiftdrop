import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { OAUTH_PROVIDER, type OAuthProvider } from '@/common/enums/oauth-provider.enum';
import { REAUTH_OPERATION } from '@/common/enums/reauth-operation.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { userOauthAccounts } from '@/database/schema';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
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
import { mailGatewayOf, waitForMailTo } from '@test/support/mail';
import { createRoleSession, extractOtp, getProfile, postProfile } from '@test/support/profile';
import { createOAuthClientSession, issueIdentityReauthGrant } from '@test/support/reauth';
import { connectAppSocket, listenTestApp, waitForDisconnect } from '@test/support/sockets';

describe('OAuth unified OTP initial password and two-code email change (e2e)', () => {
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

  it.each<OAuthProvider>([OAUTH_PROVIDER.GOOGLE, OAUTH_PROVIDER.YANDEX])(
    'should create initial password via verified-email OTP for %s OAuth-only user and preserve OAuth login',
    async (provider) => {
      const oauth = await createOAuthClientSession(app, provider);
      const oldSocket = await connectAppSocket(baseUrl, oauth.cookies);
      const disconnected = waitForDisconnect(oldSocket);

      await getAuth(app, `reauth/${provider}`).expect(HttpStatus.NOT_FOUND);
      await postProfile(app, PROFILE_ROUTES.PASSWORD_INITIAL, oauth.cookies)
        .send({ password: 'InitialPass1!' })
        .expect(HttpStatus.FORBIDDEN);

      const { grantCookie } = await issueIdentityReauthGrant(app, oauth.cookies, oauth.email, {
        operation: REAUTH_OPERATION.SET_PASSWORD,
      });

      const res = await postProfile(
        app,
        PROFILE_ROUTES.PASSWORD_INITIAL,
        `${oauth.cookies}; ${grantCookie}`,
      )
        .send({ password: 'InitialPass1!' })
        .expect(HttpStatus.OK);
      const freshCookies = sessionCookieHeader(res);

      await disconnected;
      await getAuth(app, AUTH_ROUTES.ME)
        .set(COOKIE_HEADER, oauth.cookies)
        .expect(HttpStatus.UNAUTHORIZED);

      const links = await db
        .select()
        .from(userOauthAccounts)
        .where(eq(userOauthAccounts.userId, oauth.userId));
      expect(links).toHaveLength(1);
      expect(links[0].provider).toBe(provider);
      expect((await getProfile(app, freshCookies).expect(HttpStatus.OK)).body.hasPassword).toBe(
        true,
      );

      await postAuth(app, AUTH_ROUTES.LOGIN)
        .send({ email: oauth.email, password: 'InitialPass1!' })
        .expect(HttpStatus.OK);
      await postProfile(app, PROFILE_ROUTES.PASSWORD_INITIAL, freshCookies)
        .send({ password: 'SecondPass2!' })
        .expect(HttpStatus.CONFLICT);
    },
  );

  it.each<OAuthProvider>([OAUTH_PROVIDER.GOOGLE, OAUTH_PROVIDER.YANDEX])(
    'should complete two-code email change for %s OAuth-only user and preserve ordinary OAuth initiation',
    async (provider) => {
      await getAuth(app, provider).expect(HttpStatus.FOUND);
      const oauth = await createOAuthClientSession(app, provider);
      const nextEmail = `${provider}.changed@example.com`;
      const oldSocket = await connectAppSocket(baseUrl, oauth.cookies);
      const disconnected = waitForDisconnect(oldSocket);

      const { grantCookie } = await issueIdentityReauthGrant(app, oauth.cookies, oauth.email, {
        operation: REAUTH_OPERATION.CHANGE_EMAIL,
        targetEmail: nextEmail,
      });

      await postProfile(
        app,
        PROFILE_ROUTES.EMAIL_CHANGE_REQUEST,
        `${oauth.cookies}; ${grantCookie}`,
      )
        .send({ newEmail: nextEmail })
        .expect(HttpStatus.OK);
      const secondCode = extractOtp(
        (await waitForMailTo(app, nextEmail, MAIL_KIND.EMAIL_CHANGE)).text,
      );

      const confirmRes = await postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_CONFIRM, oauth.cookies)
        .send({ code: secondCode })
        .expect(HttpStatus.OK);
      const freshCookies = sessionCookieHeader(confirmRes);

      await disconnected;
      await waitForMailTo(app, oauth.email, MAIL_KIND.SECURITY_ALERT);
      expect(confirmRes.body.email).toBe(nextEmail);
      expect(confirmRes.body.oauthProviders).toEqual([provider]);
      await getProfile(app, freshCookies).expect(HttpStatus.OK);
    },
  );

  it('should reject password-based user from OAuth-only reauth OTP and initial password creation', async () => {
    const user = await createRoleSession(app, db, ROLE.CLIENT, '8');
    await postProfile(app, PROFILE_ROUTES.REAUTH_REQUEST, user.cookies)
      .send({ operation: REAUTH_OPERATION.SET_PASSWORD })
      .expect(HttpStatus.BAD_REQUEST);
    await postProfile(app, PROFILE_ROUTES.PASSWORD_INITIAL, user.cookies)
      .send({ password: validRegistration.password })
      .expect(HttpStatus.CONFLICT);
  });
});
