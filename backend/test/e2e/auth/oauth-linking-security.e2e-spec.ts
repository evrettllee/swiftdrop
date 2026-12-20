import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { OAUTH_PROVIDER } from '@/common/enums/oauth-provider.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { notifications, oauthLinkRequests, users } from '@/database/schema';
import {
  OAUTH_LINK_ERROR_CODES,
  OAUTH_LINK_MAX_ATTEMPTS,
} from '@/modules/auth/constants/oauth-link.constants';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { OAuthLinkService } from '@/modules/auth/services/oauth-link.service';
import { OAuthService } from '@/modules/auth/services/oauth.service';
import { createTestApp } from '@test/support/app';
import {
  buildOAuthProfile,
  COOKIE_HEADER,
  getAuth,
  postAuth,
  registerUser,
} from '@test/support/auth';
import { resetTestData } from '@test/support/database';
import { mailGatewayOf } from '@test/support/mail';
import { extractOtpFromMail, issuePendingLinkCookie } from '@test/support/oauth-linking';
import { createInvitedStaff, INVITED_COURIER } from '@test/support/password-links';
import { findLinks } from '@test/support/users';

describe('OAuth linking security guards (e2e)', () => {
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

  it('should enforce attempt limits, browser binding, cancellation, and expiration', async () => {
    const reg = await registerUser(app);
    await db
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(users.userId, reg.body.user.userId));
    const profile = buildOAuthProfile({
      provider: OAUTH_PROVIDER.YANDEX,
      providerUserId: 'yandex-sec-1',
    });
    const pendingCookie = await issuePendingLinkCookie(oauthService, oauthLinkService, profile);

    await getAuth(app, AUTH_ROUTES.OAUTH_LINK_PENDING)
      .set(COOKIE_HEADER, `${pendingCookie.slice(0, -4)}zzzz`)
      .expect(HttpStatus.UNAUTHORIZED);

    await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_REQUEST)
      .set(COOKIE_HEADER, pendingCookie)
      .expect(HttpStatus.OK);
    const mail = mailGatewayOf(app).lastMailTo(reg.body.user.email);
    const validOtp = extractOtpFromMail(mail!.text);
    const wrongOtp = validOtp === '000000' ? '000001' : '000000';

    for (let i = 0; i < OAUTH_LINK_MAX_ATTEMPTS - 1; i += 1) {
      await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_CONFIRM)
        .set(COOKIE_HEADER, pendingCookie)
        .send({ code: wrongOtp })
        .expect(HttpStatus.BAD_REQUEST);
    }

    const lockoutRes = await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_CONFIRM)
      .set(COOKIE_HEADER, pendingCookie)
      .send({ code: wrongOtp })
      .expect(HttpStatus.UNAUTHORIZED);
    expect(lockoutRes.body.code).toBe(OAUTH_LINK_ERROR_CODES.TOO_MANY_ATTEMPTS);

    const exhaustedRes = await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_CONFIRM)
      .set(COOKIE_HEADER, pendingCookie)
      .send({ code: validOtp })
      .expect(HttpStatus.UNAUTHORIZED);
    expect(exhaustedRes.body.code).toBe(OAUTH_LINK_ERROR_CODES.PENDING_NOT_FOUND);

    const secondCookie = await issuePendingLinkCookie(oauthService, oauthLinkService, profile);
    await postAuth(app, AUTH_ROUTES.OAUTH_LINK_CANCEL)
      .set(COOKIE_HEADER, secondCookie)
      .expect(HttpStatus.NO_CONTENT);
    await getAuth(app, AUTH_ROUTES.OAUTH_LINK_PENDING)
      .set(COOKIE_HEADER, secondCookie)
      .expect(HttpStatus.UNAUTHORIZED);

    const thirdCookie = await issuePendingLinkCookie(oauthService, oauthLinkService, profile);
    await db.update(oauthLinkRequests).set({ expiresAt: new Date(Date.now() - 60_000) });
    const expiredRes = await getAuth(app, AUTH_ROUTES.OAUTH_LINK_PENDING)
      .set(COOKIE_HEADER, thirdCookie)
      .expect(HttpStatus.UNAUTHORIZED);
    expect(expiredRes.body.code).toBe(OAUTH_LINK_ERROR_CODES.PENDING_EXPIRED);
  });

  it('should prevent concurrent confirmation, email change during pending link, and invited staff linking', async () => {
    const reg = await registerUser(app);
    await db
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(users.userId, reg.body.user.userId));
    const profile = buildOAuthProfile({
      provider: OAUTH_PROVIDER.GOOGLE,
      providerUserId: 'google-conc-1',
      emailVerified: true,
    });
    const pendingCookie = await issuePendingLinkCookie(oauthService, oauthLinkService, profile);

    const [r1, r2] = await Promise.all([
      postAuth(app, AUTH_ROUTES.OAUTH_LINK_CONSENT).set(COOKIE_HEADER, pendingCookie),
      postAuth(app, AUTH_ROUTES.OAUTH_LINK_CONSENT).set(COOKIE_HEADER, pendingCookie),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses[0]).toBe(HttpStatus.OK);
    expect([HttpStatus.UNAUTHORIZED, HttpStatus.CONFLICT]).toContain(statuses[1]);
    expect(await findLinks(db)).toHaveLength(1);
    const notifs = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, reg.body.user.userId));
    expect(
      notifs.filter((n) => n.eventType === NOTIFICATION_EVENT_TYPE.SECURITY_OAUTH_LINKED),
    ).toHaveLength(1);

    const emailChangeCookie = await issuePendingLinkCookie(
      oauthService,
      oauthLinkService,
      buildOAuthProfile({
        provider: OAUTH_PROVIDER.YANDEX,
        providerUserId: 'yandex-chg-1',
      }),
    );
    await db
      .update(users)
      .set({ email: 'changed@example.com' })
      .where(eq(users.userId, reg.body.user.userId));
    await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_REQUEST)
      .set(COOKIE_HEADER, emailChangeCookie)
      .expect(HttpStatus.UNAUTHORIZED);

    await createInvitedStaff(db, ROLE.COURIER);
    await expect(
      oauthService.resolveLoginAttempt(buildOAuthProfile({ email: INVITED_COURIER.email })),
    ).rejects.toThrow();
  });
});
