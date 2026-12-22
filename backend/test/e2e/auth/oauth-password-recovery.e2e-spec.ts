import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { OAUTH_PROVIDER } from '@/common/enums/oauth-provider.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { AuthService } from '@/modules/auth/services/auth.service';
import { PasswordRecoveryService } from '@/modules/auth/services/password-recovery.service';
import { createTestApp } from '@test/support/app';
import { buildOAuthProfile, postAuth } from '@test/support/auth';
import { resetTestData } from '@test/support/database';
import { mailGatewayOf } from '@test/support/mail';

describe('OAuth-only password recovery (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let authService: AuthService;
  let passwordRecoveryService: PasswordRecoveryService;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DRIZZLE);
    authService = app.get(AuthService);
    passwordRecoveryService = app.get(PasswordRecoveryService);
  });

  beforeEach(async () => {
    await resetTestData(db);
    mailGatewayOf(app).clearSentMails();
  });

  afterAll(async () => {
    await app.close();
  });

  it('should allow OAuth-only verified client to set first password via forgot-password and keep OAuth login', async () => {
    const email = 'recovery.oauth@gmail.com';
    const oauthProfile = buildOAuthProfile({
      provider: OAUTH_PROVIDER.GOOGLE,
      providerUserId: 'google-recovery-1',
      email,
      emailVerified: true,
    });
    const session = await authService.loginWithOAuth(oauthProfile);

    await postAuth(app, AUTH_ROUTES.FORGOT_PASSWORD).send({ email }).expect(HttpStatus.OK);
    await passwordRecoveryService.waitForIdle();

    const recoveryMail = mailGatewayOf(app).lastMailTo(email, MAIL_KIND.PASSWORD_RECOVERY);
    const tokenMatch = recoveryMail?.text.match(/\/set-password\/([A-Za-z0-9_-]+)/);
    expect(tokenMatch?.[1]).toBeTruthy();

    await postAuth(app, `${AUTH_ROUTES.PASSWORD_LINKS}/${tokenMatch![1]}`)
      .send({ password: 'NewOAuthPassword1!' })
      .expect(HttpStatus.OK);

    const pwLogin = await postAuth(app, AUTH_ROUTES.LOGIN)
      .send({ email, password: 'NewOAuthPassword1!' })
      .expect(HttpStatus.OK);
    expect(pwLogin.body.user.userId).toBe(session.user.userId);

    const oauthAgain = await authService.loginWithOAuth(oauthProfile);
    expect(oauthAgain.user.userId).toBe(session.user.userId);
  });
});
