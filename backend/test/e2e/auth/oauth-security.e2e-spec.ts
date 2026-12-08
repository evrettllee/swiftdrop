import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { OAUTH_PROVIDER } from '@/common/enums/oauth-provider.enum';
import { REAUTH_OPERATION } from '@/common/enums/reauth-operation.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { AuthService } from '@/modules/auth/services/auth.service';
import { PasswordRecoveryService } from '@/modules/auth/services/password-recovery.service';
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
import { issueIdentityReauthGrant } from '@test/support/reauth';

describe('OAuth unverified soft-verification restrictions (e2e)', () => {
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

  it('should block recovery and initial password until OTP verifies Yandex/unverified OAuth email', async () => {
    const email = 'yandex.soft@yandex.ru';
    const session = await app.get(AuthService).loginWithOAuth(
      buildOAuthProfile({
        provider: OAUTH_PROVIDER.YANDEX,
        providerUserId: 'yandex-soft-1',
        email,
        emailVerified: false,
      }),
    );
    const cookies = `${accessCookie(session.accessToken)}; ${refreshCookie(session.refreshToken)}`;

    await postAuth(app, AUTH_ROUTES.FORGOT_PASSWORD).send({ email }).expect(HttpStatus.OK);
    await app.get(PasswordRecoveryService).waitForIdle();
    expect(mailGatewayOf(app).lastMailTo(email, MAIL_KIND.PASSWORD_RECOVERY)).toBeUndefined();

    await postProfile(app, PROFILE_ROUTES.REAUTH_REQUEST, cookies)
      .send({ operation: REAUTH_OPERATION.SET_PASSWORD })
      .expect(HttpStatus.FORBIDDEN);

    const verifyMail = await waitForMailTo(app, email, MAIL_KIND.EMAIL_VERIFICATION);
    await postAuth(app, AUTH_ROUTES.EMAIL_VERIFICATION_CONFIRM)
      .set(COOKIE_HEADER, cookies)
      .send({ code: extractOtp(verifyMail.text) })
      .expect(HttpStatus.OK);

    const { grantCookie } = await issueIdentityReauthGrant(app, cookies, email, {
      operation: REAUTH_OPERATION.SET_PASSWORD,
    });
    await postProfile(app, PROFILE_ROUTES.PASSWORD_INITIAL, `${cookies}; ${grantCookie}`)
      .send({ password: 'InitialPass1!' })
      .expect(HttpStatus.OK);

    await postAuth(app, AUTH_ROUTES.FORGOT_PASSWORD).send({ email }).expect(HttpStatus.OK);
    expect(await waitForMailTo(app, email, MAIL_KIND.PASSWORD_RECOVERY)).toBeDefined();
  });
});
