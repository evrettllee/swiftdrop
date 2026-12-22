import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { OAUTH_PROVIDER } from '@/common/enums/oauth-provider.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { notifications, users } from '@/database/schema';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import { OAUTH_LINK_CONFIRMATION_METHOD } from '@/modules/auth/constants/oauth-link.constants';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { OAuthLinkService } from '@/modules/auth/services/oauth-link.service';
import { OAuthService } from '@/modules/auth/services/oauth.service';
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
import { confirmPendingLinkByOtp, issuePendingLinkCookie } from '@test/support/oauth-linking';
import { findLinks, findUsers } from '@test/support/users';

describe('OAuth unified login-time linking for password clients (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let oauthService: OAuthService;
  let oauthLinkService: OAuthLinkService;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DRIZZLE);
    oauthService = app.get(OAuthService);
    oauthLinkService = app.get(OAuthLinkService);
  });

  beforeEach(async () => {
    await resetTestData(db);
    mailGatewayOf(app).clearSentMails();
  });

  afterAll(async () => app.close());

  const countOtpMails = (email: string) =>
    mailGatewayOf(app).sentMails.filter(
      (m) => m.to === email && m.kind === MAIL_KIND.IDENTITY_VERIFICATION,
    ).length;

  it('should link Google and Yandex via automatic initial email OTP without consent path', async () => {
    const email = 'unified.login.link@gmail.com';
    const reg = await registerUser(app, { ...validRegistration, email });
    const originalUserId = reg.body.user.userId;
    await db
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(users.userId, originalUserId));

    const googleProfile = buildOAuthProfile({
      provider: OAUTH_PROVIDER.GOOGLE,
      providerUserId: 'google-uid-unified-1',
      email,
      emailVerified: true,
    });
    const googleCookie = await issuePendingLinkCookie(
      oauthService,
      oauthLinkService,
      googleProfile,
    );
    expect(countOtpMails(email)).toBe(1);

    const googleState = await getAuth(app, AUTH_ROUTES.OAUTH_LINK_PENDING)
      .set(COOKIE_HEADER, googleCookie)
      .expect(HttpStatus.OK);
    await getAuth(app, AUTH_ROUTES.OAUTH_LINK_PENDING)
      .set(COOKIE_HEADER, googleCookie)
      .expect(HttpStatus.OK);
    expect(googleState.body).toMatchObject({
      provider: OAUTH_PROVIDER.GOOGLE,
      confirmationMethod: OAUTH_LINK_CONFIRMATION_METHOD.OTP,
      maskedEmail: 'u***k@gmail.com',
      otpSent: true,
      otpDeliveryFailed: false,
    });
    expect(googleState.body.otpSentAt).toBeTruthy();
    expect(googleState.body.resendAvailableAt).toBeTruthy();
    expect(JSON.stringify(googleState.body)).not.toContain(email);
    expect(countOtpMails(email)).toBe(1);

    await postAuth(app, 'oauth/link/consent')
      .set(COOKIE_HEADER, googleCookie)
      .expect(HttpStatus.NOT_FOUND);
    const googleConfirm = await confirmPendingLinkByOtp(app, googleCookie, email);
    expect(googleConfirm.body.user.userId).toBe(originalUserId);
    expect(getSetCookies(googleConfirm).some((c) => c.startsWith('access_token='))).toBe(true);
    expect(await oauthService.resolveLoginAttempt(googleProfile)).toMatchObject({
      kind: 'authenticated',
      user: { userId: originalUserId },
    });

    const yandexProfile = buildOAuthProfile({
      provider: OAUTH_PROVIDER.YANDEX,
      providerUserId: 'yandex-uid-unified-1',
      email,
      emailVerified: true,
    });
    const yandexCookie = await issuePendingLinkCookie(
      oauthService,
      oauthLinkService,
      yandexProfile,
    );
    expect(countOtpMails(email)).toBe(2);
    const yandexConfirm = await confirmPendingLinkByOtp(app, yandexCookie, email);
    expect(yandexConfirm.body.user.userId).toBe(originalUserId);
    expect(await oauthService.resolveLoginAttempt(yandexProfile)).toMatchObject({
      kind: 'authenticated',
      user: { userId: originalUserId },
    });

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

  it('should preserve direct registration without link OTP for a new OAuth client', async () => {
    const email = 'brand.new.oauth@gmail.com';
    const attempt = await oauthService.resolveLoginAttempt(
      buildOAuthProfile({
        provider: OAUTH_PROVIDER.GOOGLE,
        providerUserId: 'google-brand-new-1',
        email,
        emailVerified: true,
      }),
    );
    expect(attempt.kind).toBe('authenticated');
    expect(countOtpMails(email)).toBe(0);
  });
});
