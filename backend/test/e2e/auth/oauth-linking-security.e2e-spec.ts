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
  validRegistration,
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

  afterAll(async () => app.close());

  async function seedVerifiedUser(email: string): Promise<number> {
    const reg = await registerUser(app, { ...validRegistration, email });
    await db
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(users.userId, reg.body.user.userId));
    return reg.body.user.userId as number;
  }

  it('should enforce attempt limits, browser binding, cancellation, and expiration', async () => {
    const email = 'sec.guards.attempts@example.com';
    await seedVerifiedUser(email);
    const profile = buildOAuthProfile({
      provider: OAUTH_PROVIDER.YANDEX,
      providerUserId: 'yandex-sec-1',
      email,
    });
    const pendingCookie = await issuePendingLinkCookie(oauthService, oauthLinkService, profile);
    await getAuth(app, AUTH_ROUTES.OAUTH_LINK_PENDING)
      .set(COOKIE_HEADER, `${pendingCookie.slice(0, -4)}zzzz`)
      .expect(HttpStatus.UNAUTHORIZED);

    const validOtp = extractOtpFromMail(mailGatewayOf(app).lastMailTo(email)!.text);
    const wrongOtp = validOtp === '000000' ? '000001' : '000000';
    for (let i = 0; i < OAUTH_LINK_MAX_ATTEMPTS - 1; i += 1) {
      await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_CONFIRM)
        .set(COOKIE_HEADER, pendingCookie)
        .send({ code: wrongOtp })
        .expect(HttpStatus.BAD_REQUEST);
    }
    const lockout = await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_CONFIRM)
      .set(COOKIE_HEADER, pendingCookie)
      .send({ code: wrongOtp })
      .expect(HttpStatus.UNAUTHORIZED);
    expect(lockout.body.code).toBe(OAUTH_LINK_ERROR_CODES.TOO_MANY_ATTEMPTS);
    const exhausted = await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_CONFIRM)
      .set(COOKIE_HEADER, pendingCookie)
      .send({ code: validOtp })
      .expect(HttpStatus.UNAUTHORIZED);
    expect(exhausted.body.code).toBe(OAUTH_LINK_ERROR_CODES.PENDING_NOT_FOUND);

    const secondCookie = await issuePendingLinkCookie(oauthService, oauthLinkService, profile);
    await postAuth(app, AUTH_ROUTES.OAUTH_LINK_CANCEL)
      .set(COOKIE_HEADER, secondCookie)
      .expect(HttpStatus.NO_CONTENT);
    await getAuth(app, AUTH_ROUTES.OAUTH_LINK_PENDING)
      .set(COOKIE_HEADER, secondCookie)
      .expect(HttpStatus.UNAUTHORIZED);

    const thirdCookie = await issuePendingLinkCookie(oauthService, oauthLinkService, profile);
    await db.update(oauthLinkRequests).set({ expiresAt: new Date(Date.now() - 60_000) });
    const expired = await getAuth(app, AUTH_ROUTES.OAUTH_LINK_PENDING)
      .set(COOKIE_HEADER, thirdCookie)
      .expect(HttpStatus.UNAUTHORIZED);
    expect(expired.body.code).toBe(OAUTH_LINK_ERROR_CODES.PENDING_EXPIRED);
  });

  it('should prevent concurrent OTP confirmation, email change, and invited staff linking', async () => {
    const email = 'sec.guards.concurrent@gmail.com';
    const userId = await seedVerifiedUser(email);
    const profile = buildOAuthProfile({
      provider: OAUTH_PROVIDER.GOOGLE,
      providerUserId: 'google-conc-1',
      email,
      emailVerified: true,
    });
    const pendingCookie = await issuePendingLinkCookie(oauthService, oauthLinkService, profile);
    const validOtp = extractOtpFromMail(mailGatewayOf(app).lastMailTo(email)!.text);

    const [r1, r2] = await Promise.all([
      postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_CONFIRM)
        .set(COOKIE_HEADER, pendingCookie)
        .send({ code: validOtp }),
      postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_CONFIRM)
        .set(COOKIE_HEADER, pendingCookie)
        .send({ code: validOtp }),
    ]);
    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses[0]).toBe(HttpStatus.OK);
    expect([HttpStatus.UNAUTHORIZED, HttpStatus.CONFLICT]).toContain(statuses[1]);
    expect(await findLinks(db)).toHaveLength(1);
    const notifs = await db.select().from(notifications).where(eq(notifications.userId, userId));
    expect(
      notifs.filter((n) => n.eventType === NOTIFICATION_EVENT_TYPE.SECURITY_OAUTH_LINKED),
    ).toHaveLength(1);

    const emailChangeCookie = await issuePendingLinkCookie(
      oauthService,
      oauthLinkService,
      buildOAuthProfile({ provider: OAUTH_PROVIDER.YANDEX, providerUserId: 'y-chg-1', email }),
    );
    await db.update(users).set({ email: 'changed@example.com' }).where(eq(users.userId, userId));
    await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_REQUEST)
      .set(COOKIE_HEADER, emailChangeCookie)
      .expect(HttpStatus.UNAUTHORIZED);

    await createInvitedStaff(db, ROLE.COURIER);
    await expect(
      oauthService.resolveLoginAttempt(buildOAuthProfile({ email: INVITED_COURIER.email })),
    ).rejects.toThrow();
  });
});
