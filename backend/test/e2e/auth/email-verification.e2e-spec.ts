import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { MS_PER_MINUTE } from '@/common/constants/time.constants';
import { EMAIL_VERIFICATION_PURPOSE } from '@/common/enums/email-verification-purpose.enum';
import { ENV_KEYS } from '@/config/env.constants';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { emailVerificationTokens } from '@/database/schema';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { EMAIL_VERIFICATION_TTL_MINUTES } from '@/modules/auth/constants/email-verification.constants';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { AuthService } from '@/modules/auth/services/auth.service';
import { hashOpaqueToken } from '@/modules/auth/utils/opaque-token';
import { computeOtpDigest } from '@/modules/auth/utils/otp';
import { createTestApp } from '@test/support/app';
import {
  accessCookie,
  buildOAuthProfile,
  COOKIE_HEADER,
  getAuth,
  postAuth,
  refreshCookie,
  registerUser,
  validRegistration,
} from '@test/support/auth';
import { getApi, postApi } from '@test/support/http';
import { mailGatewayOf } from '@test/support/mail';
import { placeOrders } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';
import { waitForFailures } from '@test/support/service-failures';

function extractVerificationCode(text: string): string {
  const match = /\b(\d{6})\b/.exec(text);
  if (!match) {
    throw new Error('Verification code not found in mail');
  }

  return match[1];
}

describe('Email verification (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  const getRoute = jest.fn();

  beforeAll(async () => {
    app = await createTestApp([{ token: OsrmService, useValue: { getRoute } }]);
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    mailGatewayOf(app).clearSentMails();
  });

  afterAll(async () => {
    await app.close();
  });

  it('should issue 10m 6-digit OTP on registration, store HMAC digest, and confirm authenticated', async () => {
    await postAuth(app, AUTH_ROUTES.EMAIL_VERIFICATION_CONFIRM)
      .send({ code: '123456' })
      .expect(HttpStatus.UNAUTHORIZED);

    const reg = await registerUser(app);
    expect(reg.body.user.emailVerified).toBe(false);

    const mail = mailGatewayOf(app).lastMailTo(
      validRegistration.email,
      MAIL_KIND.EMAIL_VERIFICATION,
    );
    expect(mail?.text).toContain(`${EMAIL_VERIFICATION_TTL_MINUTES} минут`);
    const code = extractVerificationCode(mail?.text ?? '');
    expect(JSON.stringify(reg.body)).not.toContain(code);

    const [tokenRow] = await db
      .select()
      .from(emailVerificationTokens)
      .where(eq(emailVerificationTokens.userId, reg.body.user.userId));
    expect(tokenRow.challengeSalt).toMatch(/^[0-9a-f]{32}$/);
    expect(tokenRow.failedAttempts).toBe(0);
    expect(tokenRow.tokenHash).not.toBe(hashOpaqueToken(code));
    expect(tokenRow.tokenHash).toBe(
      computeOtpDigest(process.env[ENV_KEYS.OTP_HMAC_SECRET] ?? '', {
        userId: reg.body.user.userId,
        purpose: EMAIL_VERIFICATION_PURPOSE.VERIFY_EMAIL,
        targetEmail: validRegistration.email,
        challengeSalt: tokenRow.challengeSalt!,
        code,
      }),
    );
    expect(tokenRow.expiresAt.getTime() - tokenRow.createdAt.getTime()).toBeCloseTo(
      EMAIL_VERIFICATION_TTL_MINUTES * MS_PER_MINUTE,
      -3,
    );

    await getApi(app, `${AUTH_ROUTES.BASE}/${AUTH_ROUTES.EMAIL_VERIFICATION}/legacy-token`).expect(
      HttpStatus.NOT_FOUND,
    );
    await postApi(app, `${AUTH_ROUTES.BASE}/${AUTH_ROUTES.EMAIL_VERIFICATION}/legacy-token`).expect(
      HttpStatus.NOT_FOUND,
    );
    await postAuth(app, AUTH_ROUTES.EMAIL_VERIFICATION_CONFIRM)
      .set(COOKIE_HEADER, reg.cookies)
      .send({ code: '12345', extra: true })
      .expect(HttpStatus.BAD_REQUEST);
    await postAuth(app, AUTH_ROUTES.EMAIL_VERIFICATION_CONFIRM)
      .set(COOKIE_HEADER, reg.cookies)
      .send({ code })
      .expect(HttpStatus.OK)
      .expect(({ body }) => expect(body.emailVerified).toBe(true));

    await getAuth(app, AUTH_ROUTES.ME)
      .set(COOKIE_HEADER, reg.cookies)
      .expect(HttpStatus.OK)
      .expect(({ body }) => expect(body.emailVerified).toBe(true));
    await postAuth(app, AUTH_ROUTES.EMAIL_VERIFICATION_CONFIRM)
      .set(COOKIE_HEADER, reg.cookies)
      .send({ code })
      .expect(HttpStatus.CONFLICT);
  });

  it('should preserve registration, login, and order placement when verification mail fails or is pending', async () => {
    mailGatewayOf(app).failNextSend();

    const reg = await registerUser(app);
    expect(reg.body.user.emailVerified).toBe(false);

    const failures = await waitForFailures(db, 1);
    expect(failures[0]).toMatchObject({ service: 'mail', code: 'send_failed', message: 'EAUTH' });
    expect(JSON.stringify(failures)).not.toContain(validRegistration.email);

    await postAuth(app, AUTH_ROUTES.LOGIN)
      .send({ email: validRegistration.email, password: validRegistration.password })
      .expect(HttpStatus.OK);
    const [orderId] = await placeOrders(app, reg.cookies, 1);
    expect(orderId).toEqual(expect.any(Number));
  });

  it('should keep OAuth accounts verified and invalidate prior sessions and OTPs on claim', async () => {
    const reg = await registerUser(app);
    const oldCode = extractVerificationCode(
      mailGatewayOf(app).lastMailTo(validRegistration.email)?.text ?? '',
    );

    const claimed = await app.get(AuthService).loginWithOAuth(buildOAuthProfile());
    expect(claimed.user.emailVerified).toBe(true);

    const rows = await db
      .select()
      .from(emailVerificationTokens)
      .where(eq(emailVerificationTokens.userId, reg.body.user.userId));
    expect(rows.every((row) => row.usedAt !== null)).toBe(true);

    await postAuth(app, AUTH_ROUTES.EMAIL_VERIFICATION_CONFIRM)
      .set(COOKIE_HEADER, reg.cookies)
      .send({ code: oldCode })
      .expect(HttpStatus.UNAUTHORIZED);
    const claimedCookies = `${accessCookie(claimed.accessToken)}; ${refreshCookie(claimed.refreshToken)}`;
    await getAuth(app, AUTH_ROUTES.ME).set(COOKIE_HEADER, claimedCookies).expect(HttpStatus.OK);
    await postAuth(app, AUTH_ROUTES.EMAIL_VERIFICATION_CONFIRM)
      .set(COOKIE_HEADER, claimedCookies)
      .send({ code: oldCode })
      .expect(HttpStatus.CONFLICT);
  });
});
