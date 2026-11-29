import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { emailVerificationTokens } from '@/database/schema';
import {
  EMAIL_VERIFICATION_RESEND_COOLDOWN_MS,
  EMAIL_VERIFICATION_RESEND_USER_THROTTLE_LIMIT,
} from '@/modules/auth/constants/email-verification.constants';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { AuthService } from '@/modules/auth/services/auth.service';
import { createTestApp } from '@test/support/app';
import {
  accessCookie,
  buildOAuthProfile,
  COOKIE_HEADER,
  postAuth,
  refreshCookie,
  registerUser,
  validRegistration,
} from '@test/support/auth';
import { CLIENT_IP_HEADER } from '@test/support/constants';
import { resetTestData } from '@test/support/database';
import { mailGatewayOf } from '@test/support/mail';
import { waitForFailures } from '@test/support/service-failures';

function extractCode(text: string): string {
  const match = /\b(\d{6})\b/.exec(text);

  if (!match) {
    throw new Error('Verification code not found');
  }

  return match[1];
}

async function ageVerificationTokens(db: Database, userId: number): Promise<void> {
  await db
    .update(emailVerificationTokens)
    .set({ createdAt: new Date(Date.now() - EMAIL_VERIFICATION_RESEND_COOLDOWN_MS - 1000) })
    .where(eq(emailVerificationTokens.userId, userId));
}

describe('Email verification resend (e2e)', () => {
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

  it('should enforce 60s cooldown, challenge invalidation, user throttle, verified conflict, and 503 on SMTP failure', async () => {
    await postAuth(app, AUTH_ROUTES.EMAIL_VERIFICATION_RESEND).expect(HttpStatus.UNAUTHORIZED);

    const reg = await registerUser(app);
    const firstCode = extractCode(
      mailGatewayOf(app).lastMailTo(validRegistration.email)?.text ?? '',
    );

    await postAuth(app, AUTH_ROUTES.EMAIL_VERIFICATION_RESEND)
      .set(COOKIE_HEADER, reg.cookies)
      .expect(HttpStatus.TOO_MANY_REQUESTS);

    for (let i = 1; i < EMAIL_VERIFICATION_RESEND_USER_THROTTLE_LIMIT; i += 1) {
      await ageVerificationTokens(db, reg.body.user.userId);
      await postAuth(app, AUTH_ROUTES.EMAIL_VERIFICATION_RESEND)
        .set(COOKIE_HEADER, reg.cookies)
        .set(CLIENT_IP_HEADER, `198.51.110.${i + 1}`)
        .expect(HttpStatus.OK);
    }

    const latestCode = extractCode(
      mailGatewayOf(app).lastMailTo(validRegistration.email)?.text ?? '',
    );
    if (firstCode !== latestCode) {
      await postAuth(app, AUTH_ROUTES.EMAIL_VERIFICATION_CONFIRM)
        .set(COOKIE_HEADER, reg.cookies)
        .set(CLIENT_IP_HEADER, '198.51.110.97')
        .send({ code: firstCode })
        .expect(HttpStatus.UNPROCESSABLE_ENTITY);
    }

    await ageVerificationTokens(db, reg.body.user.userId);
    await postAuth(app, AUTH_ROUTES.EMAIL_VERIFICATION_RESEND)
      .set(COOKIE_HEADER, reg.cookies)
      .set(CLIENT_IP_HEADER, '198.51.110.99')
      .expect(HttpStatus.TOO_MANY_REQUESTS);

    await postAuth(app, AUTH_ROUTES.EMAIL_VERIFICATION_CONFIRM)
      .set(COOKIE_HEADER, reg.cookies)
      .set(CLIENT_IP_HEADER, '198.51.110.98')
      .send({ code: latestCode })
      .expect(HttpStatus.OK);

    const oauthUser = await registerUser(app, {
      ...validRegistration,
      email: 'oauth.resend@example.com',
      phone: '+375291112233',
    });
    const claimed = await app
      .get(AuthService)
      .loginWithOAuth(buildOAuthProfile({ email: 'oauth.resend@example.com' }));
    await postAuth(app, AUTH_ROUTES.EMAIL_VERIFICATION_RESEND)
      .set(COOKIE_HEADER, oauthUser.cookies)
      .expect(HttpStatus.UNAUTHORIZED);
    const claimedCookies = `${accessCookie(claimed.accessToken)}; ${refreshCookie(claimed.refreshToken)}`;
    await postAuth(app, AUTH_ROUTES.EMAIL_VERIFICATION_RESEND)
      .set(COOKIE_HEADER, claimedCookies)
      .expect(HttpStatus.CONFLICT);

    const retryUser = await registerUser(app, {
      ...validRegistration,
      email: 'smtp.resend@example.com',
      phone: '+375291112244',
    });
    await ageVerificationTokens(db, retryUser.body.user.userId);
    mailGatewayOf(app).failNextSend();
    await postAuth(app, AUTH_ROUTES.EMAIL_VERIFICATION_RESEND)
      .set(COOKIE_HEADER, retryUser.cookies)
      .expect(HttpStatus.SERVICE_UNAVAILABLE);
    expect(await waitForFailures(db, 1)).toHaveLength(1);
  });
});
