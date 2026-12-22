import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { OAUTH_PROVIDER } from '@/common/enums/oauth-provider.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { oauthLinkRequests, users } from '@/database/schema';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import { OAUTH_LINK_EMAIL_THROTTLE_LIMIT } from '@/modules/auth/constants/oauth-link.constants';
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
import { issuePendingLinkCookie } from '@test/support/oauth-linking';

describe('OAuth link mail failure recovery and email throttling (e2e)', () => {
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

  async function seedVerified(email: string, phone: string): Promise<number> {
    const reg = await registerUser(app, { ...validRegistration, email, phone });
    const userId = reg.body.user.userId as number;
    await db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.userId, userId));
    return userId;
  }

  it('should handle mail failure recovery, concurrent resends, and account-level email throttle', async () => {
    const email = 'lifecycle.mail@yandex.ru';
    const userId = await seedVerified(email, validRegistration.phone);
    const gateway = mailGatewayOf(app);
    gateway.failNextSend();
    const failedCookie = await issuePendingLinkCookie(
      oauthService,
      oauthLinkService,
      buildOAuthProfile({ provider: OAUTH_PROVIDER.YANDEX, providerUserId: 'lc-y-1', email }),
    );
    const failedState = await getAuth(app, AUTH_ROUTES.OAUTH_LINK_PENDING)
      .set(COOKIE_HEADER, failedCookie)
      .expect(HttpStatus.OK);
    expect(failedState.body).toMatchObject({ otpSent: false, otpDeliveryFailed: true });
    await db
      .update(oauthLinkRequests)
      .set({ otpSentAt: new Date(Date.now() - 65_000) })
      .where(eq(oauthLinkRequests.userId, userId));
    const [r1, r2] = await Promise.all([
      postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_REQUEST).set(COOKIE_HEADER, failedCookie),
      postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_REQUEST).set(COOKIE_HEADER, failedCookie),
    ]);
    expect([r1.status, r2.status].sort((a, b) => a - b)).toEqual([
      HttpStatus.OK,
      HttpStatus.BAD_REQUEST,
    ]);
    expect(
      gateway.sentMails.filter((m) => m.to === email && m.kind === MAIL_KIND.IDENTITY_VERIFICATION),
    ).toHaveLength(1);

    const throttleEmail = 'lifecycle.throttle@gmail.com';
    await seedVerified(throttleEmail, '+375297778899');
    for (let i = 0; i < OAUTH_LINK_EMAIL_THROTTLE_LIMIT + 1; i += 1) {
      await issuePendingLinkCookie(
        oauthService,
        oauthLinkService,
        buildOAuthProfile({
          provider: OAUTH_PROVIDER.GOOGLE,
          providerUserId: `lc-thr-${i}`,
          email: throttleEmail,
        }),
      );
    }
    expect(
      gateway.sentMails.filter(
        (m) => m.to === throttleEmail && m.kind === MAIL_KIND.IDENTITY_VERIFICATION,
      ),
    ).toHaveLength(OAUTH_LINK_EMAIL_THROTTLE_LIMIT);
  });
});
