import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { OAUTH_PROVIDER } from '@/common/enums/oauth-provider.enum';
import { REAUTH_OPERATION } from '@/common/enums/reauth-operation.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { reauthTokens } from '@/database/schema';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import { REAUTH_RESEND_COOLDOWN_MS } from '@/modules/auth/constants/reauth.constants';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { AuthService } from '@/modules/auth/services/auth.service';
import { PROFILE_ROUTES } from '@/modules/profile/constants/profile.constants';
import { createTestApp } from '@test/support/app';
import {
  accessCookie,
  buildOAuthProfile,
  COOKIE_HEADER,
  postAuth,
  refreshCookie,
} from '@test/support/auth';
import { resetTestData } from '@test/support/database';
import { mailGatewayOf, waitForMailTo } from '@test/support/mail';
import { extractOtp, postProfile } from '@test/support/profile';
import { createOAuthClientSession, issueIdentityReauthGrant } from '@test/support/reauth';

describe('OAuth reauthentication security isolation (e2e)', () => {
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

  it('should isolate OTP challenges and grants across same-second sessions of the same account', async () => {
    const profile = buildOAuthProfile({
      provider: OAUTH_PROVIDER.YANDEX,
      providerUserId: 'yandex-same-sec',
      email: 'same.sec@example.com',
    });
    const sessionA = await app.get(AuthService).loginWithOAuth(profile);
    const sessionB = await app.get(AuthService).loginWithOAuth(profile);
    const cookiesA = `${accessCookie(sessionA.accessToken)}; ${refreshCookie(sessionA.refreshToken)}`;
    const cookiesB = `${accessCookie(sessionB.accessToken)}; ${refreshCookie(sessionB.refreshToken)}`;

    await postProfile(app, PROFILE_ROUTES.REAUTH_REQUEST, cookiesA)
      .send({ operation: REAUTH_OPERATION.SET_PASSWORD })
      .expect(HttpStatus.OK);
    const otp = extractOtp(
      (await waitForMailTo(app, profile.email, MAIL_KIND.IDENTITY_VERIFICATION)).text,
    );

    await postProfile(app, PROFILE_ROUTES.REAUTH_CONFIRM, cookiesB)
      .send({ operation: REAUTH_OPERATION.SET_PASSWORD, code: otp })
      .expect(HttpStatus.FORBIDDEN);

    const confirmA = await postProfile(app, PROFILE_ROUTES.REAUTH_CONFIRM, cookiesA)
      .send({ operation: REAUTH_OPERATION.SET_PASSWORD, code: otp })
      .expect(HttpStatus.OK);
    const setCookieHeader = confirmA.headers['set-cookie'];
    const grantPair = Array.isArray(setCookieHeader)
      ? (setCookieHeader.find((c) => c.startsWith('reauth_grant='))?.split(';')[0] ?? '')
      : '';

    await postProfile(app, PROFILE_ROUTES.PASSWORD_INITIAL, `${cookiesB}; ${grantPair}`)
      .send({ password: 'InitialPass1!' })
      .expect(HttpStatus.FORBIDDEN);

    await postProfile(app, PROFILE_ROUTES.PASSWORD_INITIAL, `${cookiesA}; ${grantPair}`)
      .send({ password: 'InitialPass1!' })
      .expect(HttpStatus.OK);
  });

  it('should reject wrong operation, wrong targetEmail, wrong account, purpose crossover, replay, and expiry', async () => {
    const oauth = await createOAuthClientSession(app, OAUTH_PROVIDER.GOOGLE);
    const other = await createOAuthClientSession(app, OAUTH_PROVIDER.YANDEX, {
      providerUserId: 'yandex-other-2',
      email: 'other.user@example.com',
    });

    await postProfile(app, PROFILE_ROUTES.REAUTH_REQUEST, oauth.cookies)
      .send({ operation: REAUTH_OPERATION.CHANGE_EMAIL, targetEmail: 'first.target@example.com' })
      .expect(HttpStatus.OK);
    const idOtp = extractOtp(
      (await waitForMailTo(app, oauth.email, MAIL_KIND.IDENTITY_VERIFICATION)).text,
    );

    await postProfile(app, PROFILE_ROUTES.REAUTH_CONFIRM, other.cookies)
      .send({
        operation: REAUTH_OPERATION.CHANGE_EMAIL,
        targetEmail: 'first.target@example.com',
        code: idOtp,
      })
      .expect(HttpStatus.BAD_REQUEST);
    await postProfile(app, PROFILE_ROUTES.REAUTH_CONFIRM, oauth.cookies)
      .send({
        operation: REAUTH_OPERATION.CHANGE_EMAIL,
        targetEmail: 'wrong.target@example.com',
        code: idOtp,
      })
      .expect(HttpStatus.FORBIDDEN);
    await postProfile(app, PROFILE_ROUTES.REAUTH_CONFIRM, oauth.cookies)
      .send({ operation: REAUTH_OPERATION.SET_PASSWORD, code: idOtp })
      .expect(HttpStatus.FORBIDDEN);

    const { grantCookie } = await issueIdentityReauthGrant(app, other.cookies, other.email, {
      operation: REAUTH_OPERATION.CHANGE_EMAIL,
      targetEmail: 'other.target@example.com',
    });
    await postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_REQUEST, `${other.cookies}; ${grantCookie}`)
      .send({ newEmail: 'spoofed.target@example.com' })
      .expect(HttpStatus.FORBIDDEN);
    await postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_REQUEST, `${other.cookies}; ${grantCookie}`)
      .send({ newEmail: 'other.target@example.com' })
      .expect(HttpStatus.OK);
    const newEmailOtp = extractOtp(
      (await waitForMailTo(app, 'other.target@example.com', MAIL_KIND.EMAIL_CHANGE)).text,
    );
    await postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_CONFIRM, other.cookies)
      .send({ code: idOtp })
      .expect(HttpStatus.UNPROCESSABLE_ENTITY);

    await db
      .update(reauthTokens)
      .set({ createdAt: new Date(Date.now() - REAUTH_RESEND_COOLDOWN_MS - 1000) });
    await postProfile(app, PROFILE_ROUTES.REAUTH_REQUEST, other.cookies)
      .send({ operation: REAUTH_OPERATION.END_SESSIONS })
      .expect(HttpStatus.OK);
    await postProfile(app, PROFILE_ROUTES.REAUTH_CONFIRM, other.cookies)
      .send({ operation: REAUTH_OPERATION.END_SESSIONS, code: newEmailOtp })
      .expect(HttpStatus.UNPROCESSABLE_ENTITY);

    await db
      .update(reauthTokens)
      .set({ createdAt: new Date(Date.now() - REAUTH_RESEND_COOLDOWN_MS - 1000) });
    const endGrant = await issueIdentityReauthGrant(app, oauth.cookies, oauth.email, {
      operation: REAUTH_OPERATION.END_SESSIONS,
    });
    await db
      .update(reauthTokens)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(reauthTokens.userId, oauth.userId));
    await postProfile(
      app,
      PROFILE_ROUTES.SESSIONS_END_OTHERS,
      `${oauth.cookies}; ${endGrant.grantCookie}`,
    )
      .send({})
      .expect(HttpStatus.FORBIDDEN);

    await postAuth(app, AUTH_ROUTES.EMAIL_VERIFICATION_CONFIRM)
      .set(COOKIE_HEADER, other.cookies)
      .send({ code: idOtp })
      .expect(HttpStatus.CONFLICT);
  });
});
