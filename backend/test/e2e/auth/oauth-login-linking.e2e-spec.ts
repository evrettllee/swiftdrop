import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { OAUTH_PROVIDER } from '@/common/enums/oauth-provider.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { notifications, users } from '@/database/schema';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import {
  OAUTH_LINK_CONFIRMATION_METHOD,
  OAUTH_LINK_ERROR_CODES,
} from '@/modules/auth/constants/oauth-link.constants';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { AuthService } from '@/modules/auth/services/auth.service';
import { OAuthLinkService } from '@/modules/auth/services/oauth-link.service';
import { OAuthService } from '@/modules/auth/services/oauth.service';
import { PasswordRecoveryService } from '@/modules/auth/services/password-recovery.service';
import { createTestApp } from '@test/support/app';
import {
  buildOAuthProfile,
  COOKIE_HEADER,
  getAuth,
  getSetCookies,
  postAuth,
  registerUser,
  validRegistration,
} from '@test/support/auth';
import { resetTestData } from '@test/support/database';
import { mailGatewayOf } from '@test/support/mail';
import { extractOtpFromMail, issuePendingLinkCookie } from '@test/support/oauth-linking';
import { findLinks, findUsers } from '@test/support/users';

describe('OAuth login-time linking (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let authService: AuthService;
  let oauthService: OAuthService;
  let oauthLinkService: OAuthLinkService;
  let passwordRecoveryService: PasswordRecoveryService;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DRIZZLE);
    authService = app.get(AuthService);
    oauthService = app.get(OAuthService);
    oauthLinkService = app.get(OAuthLinkService);
    passwordRecoveryService = app.get(PasswordRecoveryService);
  });

  beforeEach(async () => {
    await resetTestData(db);
    mailGatewayOf(app).clearSentMails();
  });

  afterAll(async () => {
    await app.close();
  });

  it('should link trusted Google by consent and Yandex by OTP for an existing verified password client', async () => {
    const reg = await registerUser(app);
    const originalUserId = reg.body.user.userId;
    await db
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(users.userId, originalUserId));

    const googleProfile = buildOAuthProfile({
      provider: OAUTH_PROVIDER.GOOGLE,
      providerUserId: 'google-uid-1',
      email: validRegistration.email,
      emailVerified: true,
    });
    const googleCookie = await issuePendingLinkCookie(oauthService, oauthLinkService, googleProfile);
    const googleState = await getAuth(app, AUTH_ROUTES.OAUTH_LINK_PENDING)
      .set(COOKIE_HEADER, googleCookie)
      .expect(HttpStatus.OK);
    expect(googleState.body).toMatchObject({
      provider: OAUTH_PROVIDER.GOOGLE,
      confirmationMethod: OAUTH_LINK_CONFIRMATION_METHOD.CONSENT,
    });

    await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_REQUEST)
      .set(COOKIE_HEADER, googleCookie)
      .expect(HttpStatus.BAD_REQUEST);

    const googleConfirm = await postAuth(app, AUTH_ROUTES.OAUTH_LINK_CONSENT)
      .set(COOKIE_HEADER, googleCookie)
      .expect(HttpStatus.OK);
    expect(googleConfirm.body.user.userId).toBe(originalUserId);
    expect(getSetCookies(googleConfirm).some((c) => c.startsWith('access_token='))).toBe(true);

    const yandexProfile = buildOAuthProfile({
      provider: OAUTH_PROVIDER.YANDEX,
      providerUserId: 'yandex-uid-1',
      email: validRegistration.email,
    });
    const yandexCookie = await issuePendingLinkCookie(oauthService, oauthLinkService, yandexProfile);
    const yandexState = await getAuth(app, AUTH_ROUTES.OAUTH_LINK_PENDING)
      .set(COOKIE_HEADER, yandexCookie)
      .expect(HttpStatus.OK);
    expect(yandexState.body).toMatchObject({
      provider: OAUTH_PROVIDER.YANDEX,
      confirmationMethod: OAUTH_LINK_CONFIRMATION_METHOD.OTP,
    });

    await postAuth(app, AUTH_ROUTES.OAUTH_LINK_CONSENT)
      .set(COOKIE_HEADER, yandexCookie)
      .expect(HttpStatus.BAD_REQUEST);

    await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_REQUEST)
      .set(COOKIE_HEADER, yandexCookie)
      .expect(HttpStatus.OK);
    const mail = mailGatewayOf(app).lastMailTo(
      validRegistration.email,
      MAIL_KIND.IDENTITY_VERIFICATION,
    );
    const yandexConfirm = await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_CONFIRM)
      .set(COOKIE_HEADER, yandexCookie)
      .send({ code: extractOtpFromMail(mail!.text) })
      .expect(HttpStatus.OK);
    expect(yandexConfirm.body.user.userId).toBe(originalUserId);

    expect(await findUsers(db)).toHaveLength(1);
    expect(await findLinks(db)).toHaveLength(2);
    const notifs = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, originalUserId));
    expect(
      notifs.filter((n) => n.eventType === NOTIFICATION_EVENT_TYPE.SECURITY_OAUTH_LINKED),
    ).toHaveLength(2);
  });

  it('should link via OTP for passwordless verified email and reject unverified email', async () => {
    const verifiedSession = await authService.loginWithOAuth(
      buildOAuthProfile({
        provider: OAUTH_PROVIDER.GOOGLE,
        providerUserId: 'google-verified-1',
        email: 'verified.oauth@example.com',
        emailVerified: true,
      }),
    );
    const yandexCookie = await issuePendingLinkCookie(
      oauthService,
      oauthLinkService,
      buildOAuthProfile({
        provider: OAUTH_PROVIDER.YANDEX,
        providerUserId: 'yandex-for-verified-1',
        email: 'verified.oauth@example.com',
      }),
    );
    await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_REQUEST)
      .set(COOKIE_HEADER, yandexCookie)
      .expect(HttpStatus.OK);
    const sentMail = mailGatewayOf(app).lastMailTo(
      'verified.oauth@example.com',
      MAIL_KIND.IDENTITY_VERIFICATION,
    );
    const confirmRes = await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_CONFIRM)
      .set(COOKIE_HEADER, yandexCookie)
      .send({ code: extractOtpFromMail(sentMail!.text) })
      .expect(HttpStatus.OK);
    expect(confirmRes.body.user.userId).toBe(verifiedSession.user.userId);
    expect(confirmRes.body.user.role).toBe(ROLE.CLIENT);

    await authService.loginWithOAuth(
      buildOAuthProfile({
        provider: OAUTH_PROVIDER.YANDEX,
        providerUserId: 'yandex-unverified-2',
        email: 'unverified.oauth@example.com',
        emailVerified: false,
      }),
    );
    const unverifiedCookie = await issuePendingLinkCookie(
      oauthService,
      oauthLinkService,
      buildOAuthProfile({
        provider: OAUTH_PROVIDER.GOOGLE,
        providerUserId: 'google-for-unverified-2',
        email: 'unverified.oauth@example.com',
      }),
    );
    const state = await getAuth(app, AUTH_ROUTES.OAUTH_LINK_PENDING)
      .set(COOKIE_HEADER, unverifiedCookie)
      .expect(HttpStatus.OK);
    expect(state.body.confirmationMethod).toBe(OAUTH_LINK_CONFIRMATION_METHOD.VERIFY_EMAIL_FIRST);
    const otpReq = await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_REQUEST)
      .set(COOKIE_HEADER, unverifiedCookie)
      .expect(HttpStatus.FORBIDDEN);
    expect(otpReq.body.code).toBe(OAUTH_LINK_ERROR_CODES.EMAIL_NOT_VERIFIED);
  });

  it('should allow OAuth-only verified client to set first password via forgot-password and keep OAuth login', async () => {
    const oauthProfile = buildOAuthProfile({
      provider: OAUTH_PROVIDER.GOOGLE,
      providerUserId: 'google-recovery-1',
      email: 'recovery.oauth@gmail.com',
      emailVerified: true,
    });
    const session = await authService.loginWithOAuth(oauthProfile);

    await postAuth(app, AUTH_ROUTES.FORGOT_PASSWORD)
      .send({ email: 'recovery.oauth@gmail.com' })
      .expect(HttpStatus.OK);
    await passwordRecoveryService.waitForIdle();

    const recoveryMail = mailGatewayOf(app).lastMailTo(
      'recovery.oauth@gmail.com',
      MAIL_KIND.PASSWORD_RECOVERY,
    );
    const tokenMatch = recoveryMail?.text.match(/\/set-password\/([A-Za-z0-9_-]+)/);
    expect(tokenMatch?.[1]).toBeTruthy();

    await postAuth(app, `${AUTH_ROUTES.PASSWORD_LINKS}/${tokenMatch![1]}`)
      .send({ password: 'NewOAuthPassword1!' })
      .expect(HttpStatus.OK);

    const pwLogin = await postAuth(app, AUTH_ROUTES.LOGIN)
      .send({ email: 'recovery.oauth@gmail.com', password: 'NewOAuthPassword1!' })
      .expect(HttpStatus.OK);
    expect(pwLogin.body.user.userId).toBe(session.user.userId);

    const oauthAgain = await authService.loginWithOAuth(oauthProfile);
    expect(oauthAgain.user.userId).toBe(session.user.userId);
  });
});
