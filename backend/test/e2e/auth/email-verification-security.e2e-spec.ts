import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { EMAIL_VERIFICATION_PURPOSE } from '@/common/enums/email-verification-purpose.enum';
import { ENV_KEYS } from '@/config/env.constants';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { emailVerificationTokens, users } from '@/database/schema';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { generateOpaqueToken, hashOpaqueToken } from '@/modules/auth/utils/opaque-token';
import { computeOtpDigest, generateOtpSalt } from '@/modules/auth/utils/otp';
import { createTestApp } from '@test/support/app';
import { COOKIE_HEADER, postAuth, registerUser, validRegistration } from '@test/support/auth';
import { CLIENT_IP_HEADER } from '@test/support/constants';
import { resetTestData } from '@test/support/database';
import { sortedStatuses } from '@test/support/http';
import { mailGatewayOf } from '@test/support/mail';

function extractCode(text: string): string {
  const match = /\b(\d{6})\b/.exec(text);

  if (!match) {
    throw new Error('Verification code not found');
  }

  return match[1];
}

describe('Email verification OTP security and isolation (e2e)', () => {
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

  function confirm(cookies: string, code: string, ip: string) {
    return postAuth(app, AUTH_ROUTES.EMAIL_VERIFICATION_CONFIRM)
      .set(COOKIE_HEADER, cookies)
      .set(CLIENT_IP_HEADER, ip)
      .send({ code });
  }

  it('should reject legacy rows, wrong purpose, cross-user codes, obsolete email, blocked, deleted, and expired OTPs', async () => {
    const userA = await registerUser(app);
    const codeA = extractCode(mailGatewayOf(app).lastMailTo(validRegistration.email)?.text ?? '');

    await db
      .update(emailVerificationTokens)
      .set({ usedAt: new Date() })
      .where(eq(emailVerificationTokens.userId, userA.body.user.userId));
    await db.insert(emailVerificationTokens).values({
      userId: userA.body.user.userId,
      purpose: EMAIL_VERIFICATION_PURPOSE.VERIFY_EMAIL,
      targetEmail: validRegistration.email,
      tokenHash: hashOpaqueToken(generateOpaqueToken(32)),
      challengeSalt: null,
      expiresAt: new Date(Date.now() + 60_000),
    });
    await confirm(userA.cookies, codeA, '198.51.112.1').expect(HttpStatus.BAD_REQUEST);

    const secret = process.env[ENV_KEYS.OTP_HMAC_SECRET] ?? '';
    const changeSalt = generateOtpSalt();
    await db.insert(emailVerificationTokens).values({
      userId: userA.body.user.userId,
      purpose: EMAIL_VERIFICATION_PURPOSE.CHANGE_EMAIL,
      targetEmail: validRegistration.email,
      challengeSalt: changeSalt,
      tokenHash: computeOtpDigest(secret, {
        userId: userA.body.user.userId,
        purpose: EMAIL_VERIFICATION_PURPOSE.CHANGE_EMAIL,
        targetEmail: validRegistration.email,
        challengeSalt: changeSalt,
        code: '654321',
      }),
      expiresAt: new Date(Date.now() + 60_000),
    });
    await confirm(userA.cookies, '654321', '198.51.112.2').expect(HttpStatus.BAD_REQUEST);

    await db
      .update(emailVerificationTokens)
      .set({ usedAt: null })
      .where(eq(emailVerificationTokens.purpose, EMAIL_VERIFICATION_PURPOSE.VERIFY_EMAIL));
    await db
      .update(emailVerificationTokens)
      .set({ usedAt: new Date() })
      .where(eq(emailVerificationTokens.challengeSalt, changeSalt));

    await db
      .update(users)
      .set({ email: 'renamed@example.com' })
      .where(eq(users.userId, userA.body.user.userId));
    await confirm(userA.cookies, codeA, '198.51.112.3').expect(HttpStatus.BAD_REQUEST);

    await db
      .update(users)
      .set({ email: validRegistration.email, isBlocked: true })
      .where(eq(users.userId, userA.body.user.userId));
    await confirm(userA.cookies, codeA, '198.51.112.4').expect(HttpStatus.UNAUTHORIZED);

    await db
      .update(users)
      .set({ isBlocked: false, deletedAt: new Date() })
      .where(eq(users.userId, userA.body.user.userId));
    await confirm(userA.cookies, codeA, '198.51.112.5').expect(HttpStatus.UNAUTHORIZED);

    const expired = await registerUser(app, {
      ...validRegistration,
      email: 'expired.otp@example.com',
      phone: '+375291112288',
    });
    const expiredCode = extractCode(
      mailGatewayOf(app).lastMailTo('expired.otp@example.com')?.text ?? '',
    );
    await db
      .update(emailVerificationTokens)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(emailVerificationTokens.userId, expired.body.user.userId));
    await confirm(expired.cookies, expiredCode, '198.51.112.6').expect(HttpStatus.BAD_REQUEST);
  });

  it('should confirm only once under concurrent submissions and isolate OTPs across users', async () => {
    const userA = await registerUser(app);
    const codeA = extractCode(mailGatewayOf(app).lastMailTo(validRegistration.email)?.text ?? '');
    const userB = await registerUser(app, {
      ...validRegistration,
      email: 'other.verify@example.com',
      phone: '+375291112266',
    });
    const codeB = extractCode(
      mailGatewayOf(app).lastMailTo('other.verify@example.com')?.text ?? '',
    );
    if (codeA !== codeB) {
      await confirm(userB.cookies, codeA, '198.51.112.7').expect(HttpStatus.UNPROCESSABLE_ENTITY);
    }

    const raceResults = await Promise.all([
      confirm(userA.cookies, codeA, '198.51.112.8'),
      confirm(userA.cookies, codeA, '198.51.112.9'),
    ]);
    expect(sortedStatuses(raceResults)).toEqual([HttpStatus.OK, HttpStatus.CONFLICT]);
  });
});
