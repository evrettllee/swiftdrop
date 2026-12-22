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
  getAuth,
  getSetCookies,
  postAuth,
  registerUser,
  validRegistration,
} from '@test/support/auth';
import { resetTestData } from '@test/support/database';
import { mailGatewayOf } from '@test/support/mail';
import { issuePendingLinkCookie } from '@test/support/oauth-linking';
import { findLinks } from '@test/support/users';

describe('OAuth legacy consent request durable invalidation (e2e)', () => {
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

  async function seedLegacyConsent(email: string, providerUserId: string) {
    const cookie = await issuePendingLinkCookie(
      oauthService,
      oauthLinkService,
      buildOAuthProfile({ provider: OAUTH_PROVIDER.GOOGLE, providerUserId, email }),
    );
    const [row] = await db
      .select()
      .from(oauthLinkRequests)
      .where(eq(oauthLinkRequests.providerUserId, providerUserId));
    await db
      .update(oauthLinkRequests)
      .set({ confirmationMethod: 'consent', otpHash: null, challengeSalt: null, otpSentAt: null })
      .where(eq(oauthLinkRequests.linkRequestId, row.linkRequestId));
    return { cookie, linkRequestId: row.linkRequestId };
  }

  async function isConsumed(linkRequestId: number): Promise<boolean> {
    const [row] = await db
      .select({ consumedAt: oauthLinkRequests.consumedAt })
      .from(oauthLinkRequests)
      .where(eq(oauthLinkRequests.linkRequestId, linkRequestId));
    return row?.consumedAt !== null;
  }

  it('should durably consume legacy consent rows on pending, requestOtp, and confirmOtp', async () => {
    const email = 'lifecycle.legacy@gmail.com';
    const reg = await registerUser(app, { ...validRegistration, email });
    await db
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(users.userId, reg.body.user.userId));

    const first = await seedLegacyConsent(email, 'lc-leg-pending');
    await postAuth(app, 'oauth/link/consent')
      .set(COOKIE_HEADER, first.cookie)
      .expect(HttpStatus.NOT_FOUND);
    const firstRes = await getAuth(app, AUTH_ROUTES.OAUTH_LINK_PENDING)
      .set(COOKIE_HEADER, first.cookie)
      .expect(HttpStatus.UNAUTHORIZED);
    expect(firstRes.body.code).toBe(OAUTH_LINK_ERROR_CODES.PENDING_EXPIRED);
    expect(await isConsumed(first.linkRequestId)).toBe(true);
    const firstAgain = await getAuth(app, AUTH_ROUTES.OAUTH_LINK_PENDING)
      .set(COOKIE_HEADER, first.cookie)
      .expect(HttpStatus.UNAUTHORIZED);
    expect(firstAgain.body.code).toBe(OAUTH_LINK_ERROR_CODES.PENDING_NOT_FOUND);

    const second = await seedLegacyConsent(email, 'lc-leg-req');
    const secondRes = await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_REQUEST)
      .set(COOKIE_HEADER, second.cookie)
      .expect(HttpStatus.UNAUTHORIZED);
    expect(secondRes.body.code).toBe(OAUTH_LINK_ERROR_CODES.PENDING_EXPIRED);
    expect(await isConsumed(second.linkRequestId)).toBe(true);
    const secondAgain = await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_REQUEST)
      .set(COOKIE_HEADER, second.cookie)
      .expect(HttpStatus.UNAUTHORIZED);
    expect(secondAgain.body.code).toBe(OAUTH_LINK_ERROR_CODES.PENDING_NOT_FOUND);

    const third = await seedLegacyConsent(email, 'lc-leg-conf');
    const confirmRes = await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_CONFIRM)
      .set(COOKIE_HEADER, third.cookie)
      .send({ code: '123456' })
      .expect(HttpStatus.UNAUTHORIZED);
    expect(confirmRes.body.code).toBe(OAUTH_LINK_ERROR_CODES.PENDING_EXPIRED);
    expect(getSetCookies(confirmRes).some((c) => c.startsWith('access_token='))).toBe(false);
    expect(await isConsumed(third.linkRequestId)).toBe(true);
    expect(await findLinks(db)).toHaveLength(0);
  });
});
