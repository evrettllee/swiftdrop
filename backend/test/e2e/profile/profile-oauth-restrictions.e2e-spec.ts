import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { CSRF_HEADER_NAME, CSRF_HEADER_VALUE } from '@/common/constants/csrf.constants';
import { OAUTH_PROVIDER } from '@/common/enums/oauth-provider.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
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

describe('Profile OAuth conflicts and staff restrictions (e2e)', () => {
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
