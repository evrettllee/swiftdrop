import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { OAUTH_PROVIDER } from '@/common/enums/oauth-provider.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { notifications, users } from '@/database/schema';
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

describe('OAuth login-time linking for password clients (e2e)', () => {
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

    const googleCookie = await issuePendingLinkCookie(
      oauthService,
      oauthLinkService,
      buildOAuthProfile({
        provider: OAUTH_PROVIDER.GOOGLE,
        providerUserId: 'google-uid-1',
        email: validRegistration.email,
        emailVerified: true,
      }),
    );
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

    const yandexCookie = await issuePendingLinkCookie(
      oauthService,
      oauthLinkService,
      buildOAuthProfile({
        provider: OAUTH_PROVIDER.YANDEX,
        providerUserId: 'yandex-uid-1',
        email: validRegistration.email,
      }),
    );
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

    const yandexConfirm = await confirmPendingLinkByOtp(app, yandexCookie, validRegistration.email);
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
});
