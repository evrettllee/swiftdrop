import { HttpStatus, UnauthorizedException } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { OAUTH_PROVIDER } from '@/common/enums/oauth-provider.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { users } from '@/database/schema';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import { OAUTH_ERROR_MESSAGES } from '@/modules/auth/constants/oauth.constants';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { AuthService } from '@/modules/auth/services/auth.service';
import { createTestApp } from '@test/support/app';
import {
  buildOAuthProfile,
  COOKIE_HEADER,
  getAuth,
  postAuth,
  refreshCookie,
  registerUser,
  validRegistration,
} from '@test/support/auth';
import { resetTestData } from '@test/support/database';
import { mailGatewayOf } from '@test/support/mail';
import { findLinks, findUsers } from '@test/support/users';

describe('OAuth login (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let authService: AuthService;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DRIZZLE);
    authService = app.get(AuthService);
  });

  beforeEach(async () => {
    await resetTestData(db);
    mailGatewayOf(app).clearSentMails();
  });

  afterAll(async () => {
    await app.close();
  });

  it('should create a verified client when Google profile is authoritatively verified', async () => {
    const profile = buildOAuthProfile();

    const result = await authService.loginWithOAuth(profile);
    const [user] = await findUsers(db);

    expect(result.user).toMatchObject({
      email: profile.email,
      role: ROLE.CLIENT,
      emailVerified: true,
    });
    expect(user.passwordHash).toBeNull();
    expect(user.emailVerifiedAt).not.toBeNull();
    expect(
      mailGatewayOf(app).lastMailTo(profile.email, MAIL_KIND.EMAIL_VERIFICATION),
    ).toBeUndefined();
    expect(await findLinks(db)).toHaveLength(1);
  });

  it('should create an unverified client and send OTP when provider email is unverified', async () => {
    const yandexProfile = buildOAuthProfile({
      provider: OAUTH_PROVIDER.YANDEX,
      providerUserId: 'yandex-unverified-1',
      email: 'new.yandex@yandex.ru',
      emailVerified: false,
    });

    const result = await authService.loginWithOAuth(yandexProfile);
    const [user] = await findUsers(db);

    expect(result.user).toMatchObject({
      email: yandexProfile.email,
      role: ROLE.CLIENT,
      emailVerified: false,
    });
    expect(user.emailVerifiedAt).toBeNull();
    expect(
      mailGatewayOf(app).lastMailTo(yandexProfile.email, MAIL_KIND.EMAIL_VERIFICATION),
    ).toBeDefined();
  });

  it('should keep linked identity bound by provider id even if provider email changes later', async () => {
    const profile = buildOAuthProfile({ email: 'first@gmail.com' });
    const first = await authService.loginWithOAuth(profile);

    await registerUser(app, {
      ...validRegistration,
      email: 'colliding@gmail.com',
      phone: '+375291112299',
    });

    const second = await authService.loginWithOAuth({ ...profile, email: 'colliding@gmail.com' });

    expect(second.user.userId).toBe(first.user.userId);
    expect(second.user.email).toBe('first@gmail.com');
    expect(await findUsers(db)).toHaveLength(2);
    expect(await findLinks(db)).toHaveLength(1);
  });

  it('should refuse linking or claiming any existing account on matching email for both providers', async () => {
    const { body, cookies, refreshToken } = await registerUser(app);
    await db
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(users.userId, body.user.userId));

    for (const provider of [OAUTH_PROVIDER.GOOGLE, OAUTH_PROVIDER.YANDEX]) {
      const login = authService.loginWithOAuth(
        buildOAuthProfile({
          provider,
          providerUserId: `${provider}-collision`,
          emailVerified: provider === OAUTH_PROVIDER.GOOGLE,
        }),
      );

      await expect(login).rejects.toBeInstanceOf(UnauthorizedException);
      await expect(login).rejects.toMatchObject({
        message: OAUTH_ERROR_MESSAGES.EXISTING_ACCOUNT_SIGN_IN,
      });
    }

    const [user] = await findUsers(db);
    expect(user.passwordHash).not.toBeNull();
    expect(await findLinks(db)).toHaveLength(0);
    await getAuth(app, AUTH_ROUTES.ME).set(COOKIE_HEADER, cookies).expect(HttpStatus.OK);
    await postAuth(app, AUTH_ROUTES.REFRESH)
      .set(COOKIE_HEADER, refreshCookie(refreshToken))
      .expect(HttpStatus.OK);
  });
});
