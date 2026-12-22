import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { OAUTH_PROVIDER } from '@/common/enums/oauth-provider.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { oauthLinkRequests, users } from '@/database/schema';
import { OAUTH_LINK_ERROR_CODES } from '@/modules/auth/constants/oauth-link.constants';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { OAuthLinkService } from '@/modules/auth/services/oauth-link.service';
import { OAuthService } from '@/modules/auth/services/oauth.service';
import { createTestApp } from '@test/support/app';
import {
  buildOAuthProfile,
  COOKIE_HEADER,
  postAuth,
  registerUser,
  validRegistration,
} from '@test/support/auth';
import { resetTestData } from '@test/support/database';
import { mailGatewayOf } from '@test/support/mail';
import { extractOtpFromMail, issuePendingLinkCookie } from '@test/support/oauth-linking';

describe('OAuth link OTP resend cooldown and attempts (e2e)', () => {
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

  it('should base resend cooldown on otpSentAt, keep expiresAt and failedAttempts, and invalidate previous OTP', async () => {
    const email = 'lifecycle.resend@gmail.com';
    const reg = await registerUser(app, { ...validRegistration, email });
    const userId = reg.body.user.userId as number;
    await db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.userId, userId));

    const cookie = await issuePendingLinkCookie(
      oauthService,
      oauthLinkService,
      buildOAuthProfile({ provider: OAUTH_PROVIDER.GOOGLE, providerUserId: 'lc-g-1', email }),
    );
    const [initialRow] = await db
      .select()
      .from(oauthLinkRequests)
      .where(eq(oauthLinkRequests.userId, userId));
    const firstOtp = extractOtpFromMail(mailGatewayOf(app).lastMailTo(email)!.text);
    const wrongOtp = firstOtp === '000000' ? '000001' : '000000';

    for (let i = 0; i < 3; i += 1) {
      await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_CONFIRM)
        .set(COOKIE_HEADER, cookie)
        .send({ code: wrongOtp })
        .expect(HttpStatus.BAD_REQUEST);
    }
    const immediateResend = await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_REQUEST)
      .set(COOKIE_HEADER, cookie)
      .expect(HttpStatus.BAD_REQUEST);
    expect(immediateResend.body.code).toBe(OAUTH_LINK_ERROR_CODES.RESEND_COOLDOWN);

    await db
      .update(oauthLinkRequests)
      .set({
        createdAt: new Date(Date.now() - 120_000),
        otpSentAt: new Date(Date.now() - 65_000),
      })
      .where(eq(oauthLinkRequests.linkRequestId, initialRow.linkRequestId));

    const resendRes = await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_REQUEST)
      .set(COOKIE_HEADER, cookie)
      .expect(HttpStatus.OK);
    expect(resendRes.body.expiresAt).toBe(initialRow.expiresAt.toISOString());

    const secondOtp = extractOtpFromMail(mailGatewayOf(app).lastMailTo(email)!.text);
    expect(secondOtp).not.toBe(firstOtp);
    const [afterResendRow] = await db
      .select()
      .from(oauthLinkRequests)
      .where(eq(oauthLinkRequests.linkRequestId, initialRow.linkRequestId));
    expect(afterResendRow.failedAttempts).toBe(3);

    const secondImmediateResend = await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_REQUEST)
      .set(COOKIE_HEADER, cookie)
      .expect(HttpStatus.BAD_REQUEST);
    expect(secondImmediateResend.body.code).toBe(OAUTH_LINK_ERROR_CODES.RESEND_COOLDOWN);

    await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_CONFIRM)
      .set(COOKIE_HEADER, cookie)
      .send({ code: firstOtp })
      .expect(HttpStatus.BAD_REQUEST);
    const fifthWrong = await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_CONFIRM)
      .set(COOKIE_HEADER, cookie)
      .send({ code: firstOtp })
      .expect(HttpStatus.UNAUTHORIZED);
    expect(fifthWrong.body.code).toBe(OAUTH_LINK_ERROR_CODES.TOO_MANY_ATTEMPTS);
  });
});
