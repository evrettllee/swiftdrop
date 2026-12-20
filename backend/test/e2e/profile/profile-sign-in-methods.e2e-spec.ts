import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { CSRF_HEADER_NAME, CSRF_HEADER_VALUE } from '@/common/constants/csrf.constants';
import { OAUTH_PROVIDER } from '@/common/enums/oauth-provider.enum';
import { REAUTH_OPERATION } from '@/common/enums/reauth-operation.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { reauthTokens, userOauthAccounts, users } from '@/database/schema';
import { OAUTH_LINK_ERROR_CODES } from '@/modules/auth/constants/oauth-link.constants';
import { AuthService } from '@/modules/auth/services/auth.service';
import { OAuthProfileLinkService } from '@/modules/auth/services/oauth-profile-link.service';
import { PROFILE_ROUTES } from '@/modules/profile/constants/profile.constants';
import { UsersService } from '@/modules/users/services/users.service';
import { createTestApp } from '@test/support/app';
import {
  buildOAuthProfile,
  COOKIE_HEADER,
  registerUser,
  validRegistration,
} from '@test/support/auth';
import { resetTestData } from '@test/support/database';
import { mailGatewayOf } from '@test/support/mail';
import { obtainOAuthReauthGrant } from '@test/support/oauth-linking';

describe('Profile sign-in methods OAuth linking and unlinking (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let authService: AuthService;
  let oauthProfileLinkService: OAuthProfileLinkService;
  let usersService: UsersService;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DRIZZLE);
    authService = app.get(AuthService);
    oauthProfileLinkService = app.get(OAuthProfileLinkService);
    usersService = app.get(UsersService);
  });

  beforeEach(async () => {
    await resetTestData(db);
    mailGatewayOf(app).clearSentMails();
  });

  afterAll(async () => {
    await app.close();
  });

  it('should support profile startLink, completeProfileLink, unlink via OTP, and protect last usable method', async () => {
    const reg = await registerUser(app);
    await db
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(users.userId, reg.body.user.userId));

    const linkGrant = await obtainOAuthReauthGrant(
      app,
      reg.cookies,
      validRegistration.email,
      REAUTH_OPERATION.LINK_OAUTH,
    );
    const startRes = await request(app.getHttpServer())
      .post(`/api/${PROFILE_ROUTES.BASE}/sign-in-methods/oauth/google/start`)
      .set(CSRF_HEADER_NAME, CSRF_HEADER_VALUE)
      .set(COOKIE_HEADER, `${reg.cookies}; ${linkGrant}`)
      .send({})
      .expect(HttpStatus.OK);
    expect(startRes.body).toEqual({ redirectUrl: '/api/auth/google/link' });

    await oauthProfileLinkService.completeProfileLink(
      reg.body.user.userId,
      buildOAuthProfile({ provider: OAUTH_PROVIDER.GOOGLE, providerUserId: 'profile-google-1' }),
    );

    await db
      .update(reauthTokens)
      .set({ createdAt: new Date(Date.now() - 120_000) })
      .where(eq(reauthTokens.userId, reg.body.user.userId));

    const unlinkGrant = await obtainOAuthReauthGrant(
      app,
      reg.cookies,
      validRegistration.email,
      REAUTH_OPERATION.UNLINK_OAUTH,
    );
    const unlinkRes = await request(app.getHttpServer())
      .delete(`/api/${PROFILE_ROUTES.BASE}/sign-in-methods/oauth/google`)
      .set(CSRF_HEADER_NAME, CSRF_HEADER_VALUE)
      .set(COOKIE_HEADER, `${reg.cookies}; ${unlinkGrant}`)
      .send({})
      .expect(HttpStatus.OK);
    expect(unlinkRes.body.oauthProviders).toEqual([]);

    const pwless = await authService.loginWithOAuth(
      buildOAuthProfile({
        provider: OAUTH_PROVIDER.GOOGLE,
        providerUserId: 'pwless-g-1',
        email: 'pwless@gmail.com',
        emailVerified: true,
      }),
    );
    await oauthProfileLinkService.completeProfileLink(
      pwless.user.userId,
      buildOAuthProfile({
        provider: OAUTH_PROVIDER.YANDEX,
        providerUserId: 'pwless-y-1',
        email: 'pwless@yandex.ru',
      }),
    );
    const pwlessCookie = `access_token=${pwless.accessToken}`;
    const grantCookie = await obtainOAuthReauthGrant(app, pwlessCookie, 'pwless@gmail.com');

    const [u1, u2] = await Promise.all([
      request(app.getHttpServer())
        .delete(`/api/${PROFILE_ROUTES.BASE}/sign-in-methods/oauth/google`)
        .set(CSRF_HEADER_NAME, CSRF_HEADER_VALUE)
        .set(COOKIE_HEADER, `${pwlessCookie}; ${grantCookie}`)
        .send({}),
      request(app.getHttpServer())
        .delete(`/api/${PROFILE_ROUTES.BASE}/sign-in-methods/oauth/yandex`)
        .set(CSRF_HEADER_NAME, CSRF_HEADER_VALUE)
        .set(COOKIE_HEADER, `${pwlessCookie}; ${grantCookie}`)
        .send({}),
    ]);

    expect([u1.status, u2.status].sort((a, b) => a - b)).toEqual([
      HttpStatus.OK,
      HttpStatus.FORBIDDEN,
    ]);
    expect(
      await db
        .select()
        .from(userOauthAccounts)
        .where(eq(userOauthAccounts.userId, pwless.user.userId)),
    ).toHaveLength(1);
  });

  it('should reject provider conflict across users and restrict staff roles', async () => {
    const first = await registerUser(app);
    await oauthProfileLinkService.completeProfileLink(
      first.body.user.userId,
      buildOAuthProfile({ provider: OAUTH_PROVIDER.GOOGLE, providerUserId: 'shared-google-id' }),
    );
    const second = await registerUser(app, {
      ...validRegistration,
      email: 'second@example.com',
      phone: '+375297654321',
    });
    await expect(
      oauthProfileLinkService.completeProfileLink(
        second.body.user.userId,
        buildOAuthProfile({
          provider: OAUTH_PROVIDER.GOOGLE,
          providerUserId: 'shared-google-id',
          email: 'second@example.com',
        }),
      ),
    ).rejects.toMatchObject({ response: { code: OAUTH_LINK_ERROR_CODES.PROVIDER_CONFLICT } });

    const courierUser = await usersService.create({
      firstName: 'Courier',
      lastName: 'User',
      email: 'courier.role@example.com',
      phone: '+375291112233',
      passwordHash: 'hash',
      roleName: ROLE.COURIER,
    });
    const courierSession = await authService.issueFreshSession(courierUser, ROLE.COURIER);
    await request(app.getHttpServer())
      .post(`/api/${PROFILE_ROUTES.BASE}/sign-in-methods/oauth/google/start`)
      .set(CSRF_HEADER_NAME, CSRF_HEADER_VALUE)
      .set(COOKIE_HEADER, `access_token=${courierSession.accessToken}`)
      .send({})
      .expect(HttpStatus.FORBIDDEN);
  });
});
