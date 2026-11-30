import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { OAUTH_PROVIDER } from '@/common/enums/oauth-provider.enum';
import { OAUTH_ERROR_MESSAGES } from '@/modules/auth/constants/oauth.constants';
import { AuthService } from '@/modules/auth/services/auth.service';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { registerUser, validRegistration, buildOAuthProfile } from '@test/support/auth';
import { createTestApp } from '@test/support/app';
import { resetTestData } from '@test/support/database';
import { blockUser, findLinks, findUsers } from '@test/support/users';

describe('OAuth rejections and collisions (e2e)', () => {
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
  });

  afterAll(async () => {
    await app.close();
  });

  it('should reject linking another provider when an OAuth client already exists for the same email', async () => {
    await authService.loginWithOAuth(
      buildOAuthProfile({ provider: OAUTH_PROVIDER.GOOGLE, email: 'shared@gmail.com' }),
    );

    const yandexAttempt = authService.loginWithOAuth(
      buildOAuthProfile({
        provider: OAUTH_PROVIDER.YANDEX,
        providerUserId: 'yandex-2',
        email: 'shared@gmail.com',
        emailVerified: false,
      }),
    );

    await expect(yandexAttempt).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(yandexAttempt).rejects.toMatchObject({
      message: OAUTH_ERROR_MESSAGES.EXISTING_ACCOUNT_SIGN_IN,
    });
    expect(await findUsers(db)).toHaveLength(1);
    expect(await findLinks(db)).toHaveLength(1);
  });

  it('should handle concurrent unlinked OAuth logins for the same email without duplicate users', async () => {
    const first = buildOAuthProfile({ providerUserId: 'concurrent-1', email: 'race@gmail.com' });
    const second = buildOAuthProfile({ providerUserId: 'concurrent-2', email: 'race@gmail.com' });

    const settled = await Promise.allSettled([
      authService.loginWithOAuth(first),
      authService.loginWithOAuth(second),
    ]);

    expect(settled.filter((item) => item.status === 'fulfilled')).toHaveLength(1);
    expect(settled.filter((item) => item.status === 'rejected')).toHaveLength(1);
    expect(await findUsers(db)).toHaveLength(1);
    expect(await findLinks(db)).toHaveLength(1);
  });

  it('should reject the login without mutating the account when an existing account with the same email is blocked', async () => {
    await registerUser(app);
    await blockUser(db, validRegistration.email);

    await expect(authService.loginWithOAuth(buildOAuthProfile())).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    const [user] = await findUsers(db);
    expect(user.emailVerifiedAt).toBeNull();
    expect(user.passwordHash).not.toBeNull();
    expect(await findLinks(db)).toHaveLength(0);
  });

  it('should reject the login when the user gets blocked after the account was linked', async () => {
    const profile = buildOAuthProfile();
    await authService.loginWithOAuth(profile);
    await blockUser(db, profile.email);

    await expect(authService.loginWithOAuth(profile)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
