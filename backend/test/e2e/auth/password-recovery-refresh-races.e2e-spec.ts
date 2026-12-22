import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { users } from '@/database/schema';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { ACCESS_COOKIE_NAME } from '@/modules/auth/constants/tokens.constants';
import { PasswordRecoveryService } from '@/modules/auth/services/password-recovery.service';
import { TokensService } from '@/modules/auth/services/tokens.service';
import { UsersService } from '@/modules/users/services/users.service';
import { createAdmin, insertUser } from '@test/support/admin';
import { postBlock } from '@test/support/admin-access';
import { createTestApp } from '@test/support/app';
import {
  COOKIE_HEADER,
  extractAccessToken,
  extractRefreshToken,
  getAuth,
  postAuth,
  refreshCookie,
  registerUser,
  sessionCookieHeader,
  validRegistration,
} from '@test/support/auth';
import { CLIENT_IP_HEADER } from '@test/support/constants';
import { resetTestData } from '@test/support/database';
import { mailGatewayOf } from '@test/support/mail';
import { NEW_PASSWORD, postPasswordLink } from '@test/support/password-links';

function extractLinkToken(text: string): string {
  const match = /\/set-password\/([A-Za-z0-9_-]{43})/.exec(text);

  if (!match) {
    throw new Error('Recovery token not found');
  }

  return match[1];
}

describe('Session cutoff and refresh races (e2e)', () => {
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

  it('should invalidate sessions across repeated same-second revocations and reject concurrent refresh with recovery or block', async () => {
    const email = validRegistration.email;
    const reg = await registerUser(app);
    await db
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(users.userId, reg.body.user.userId));

    const tokensService = app.get(TokensService);
    const usersService = app.get(UsersService);
    const firstCutoff = await tokensService.endAllSessions(reg.body.user.userId);
    const midUser = await usersService.findById(reg.body.user.userId);
    const midSession = await tokensService.issueSessionTokens(midUser!, ROLE.CLIENT);
    const secondCutoff = await tokensService.endAllSessions(reg.body.user.userId);
    expect(secondCutoff.getTime()).toBeGreaterThan(firstCutoff.getTime());
    const latestUser = await usersService.findById(reg.body.user.userId);
    const latestSession = await tokensService.issueSessionTokens(latestUser!, ROLE.CLIENT);

    await getAuth(app, AUTH_ROUTES.ME)
      .set(COOKIE_HEADER, `${ACCESS_COOKIE_NAME}=${midSession.accessToken}`)
      .expect(HttpStatus.UNAUTHORIZED);
    await getAuth(app, AUTH_ROUTES.ME)
      .set(COOKIE_HEADER, `${ACCESS_COOKIE_NAME}=${latestSession.accessToken}`)
      .expect(HttpStatus.OK);

    const loginRes = await postAuth(app, AUTH_ROUTES.LOGIN)
      .send({ email, password: validRegistration.password })
      .expect(HttpStatus.OK);
    const activeRefresh = extractRefreshToken(loginRes);

    await postAuth(app, AUTH_ROUTES.FORGOT_PASSWORD)
      .set(CLIENT_IP_HEADER, '198.51.106.2')
      .send({ email })
      .expect(HttpStatus.OK);
    await app.get(PasswordRecoveryService).waitForIdle();
    const recoveryToken = extractLinkToken(mailGatewayOf(app).lastMailTo(email)?.text ?? '');

    const [refreshResult, resetResult] = await Promise.all([
      postAuth(app, AUTH_ROUTES.REFRESH).set(COOKIE_HEADER, refreshCookie(activeRefresh)),
      postPasswordLink(app, recoveryToken, NEW_PASSWORD),
    ]);
    expect(resetResult.status).toBe(HttpStatus.OK);

    if (refreshResult.status === HttpStatus.OK) {
      await postAuth(app, AUTH_ROUTES.REFRESH)
        .set(COOKIE_HEADER, refreshCookie(extractRefreshToken(refreshResult)))
        .expect(HttpStatus.UNAUTHORIZED);
      await getAuth(app, AUTH_ROUTES.ME)
        .set(COOKIE_HEADER, `${ACCESS_COOKIE_NAME}=${extractAccessToken(refreshResult)}`)
        .expect(HttpStatus.UNAUTHORIZED);
    } else {
      expect(refreshResult.status).toBe(HttpStatus.UNAUTHORIZED);
    }

    const adminCookies = await createAdmin(app, db);
    const blockTargetId = await insertUser(db, {
      role: ROLE.CLIENT,
      email: 'block.race@example.com',
    });
    const targetRefresh = await tokensService.createRefreshToken(blockTargetId);
    const [blockRefresh, blockResult] = await Promise.all([
      postAuth(app, AUTH_ROUTES.REFRESH).set(COOKIE_HEADER, refreshCookie(targetRefresh)),
      postBlock(app, adminCookies, blockTargetId),
    ]);
    expect(blockResult.status).toBe(HttpStatus.OK);

    if (blockRefresh.status === HttpStatus.OK) {
      await getAuth(app, AUTH_ROUTES.ME)
        .set(COOKIE_HEADER, sessionCookieHeader(blockRefresh))
        .expect(HttpStatus.UNAUTHORIZED);
    } else {
      expect(blockRefresh.status).toBe(HttpStatus.UNAUTHORIZED);
    }
  });
});
