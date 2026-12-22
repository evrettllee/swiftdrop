import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { OAUTH_PROVIDER } from '@/common/enums/oauth-provider.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import {
  OAUTH_LINK_CONFIRMATION_METHOD,
  OAUTH_LINK_ERROR_CODES,
} from '@/modules/auth/constants/oauth-link.constants';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { AuthService } from '@/modules/auth/services/auth.service';
import { OAuthLinkService } from '@/modules/auth/services/oauth-link.service';
import { OAuthService } from '@/modules/auth/services/oauth.service';
import { createTestApp } from '@test/support/app';
import { buildOAuthProfile, COOKIE_HEADER, getAuth, postAuth } from '@test/support/auth';
import { resetTestData } from '@test/support/database';
import { mailGatewayOf } from '@test/support/mail';
import { confirmPendingLinkByOtp, issuePendingLinkCookie } from '@test/support/oauth-linking';

describe('OAuth login-time linking for passwordless clients (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let authService: AuthService;
  let oauthService: OAuthService;
  let oauthLinkService: OAuthLinkService;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DRIZZLE);
    authService = app.get(AuthService);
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
    const confirmRes = await confirmPendingLinkByOtp(
      app,
      yandexCookie,
      'verified.oauth@example.com',
    );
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
    expect(
      mailGatewayOf(app).sentMails.filter(
        (m) =>
          m.to === 'unverified.oauth@example.com' && m.kind === MAIL_KIND.IDENTITY_VERIFICATION,
      ),
    ).toHaveLength(0);
    const otpReq = await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_REQUEST)
      .set(COOKIE_HEADER, unverifiedCookie)
      .expect(HttpStatus.FORBIDDEN);
    expect(otpReq.body.code).toBe(OAUTH_LINK_ERROR_CODES.EMAIL_NOT_VERIFIED);
  });
});
