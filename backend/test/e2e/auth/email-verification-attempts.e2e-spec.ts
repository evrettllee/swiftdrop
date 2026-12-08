import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { emailVerificationTokens } from '@/database/schema';
import {
  EMAIL_VERIFICATION_CONFIRM_USER_THROTTLE_LIMIT,
  EMAIL_VERIFICATION_MAX_ATTEMPTS,
  EMAIL_VERIFICATION_RESEND_COOLDOWN_MS,
} from '@/modules/auth/constants/email-verification.constants';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { createTestApp } from '@test/support/app';
import { COOKIE_HEADER, postAuth, registerUser, validRegistration } from '@test/support/auth';
import { CLIENT_IP_HEADER } from '@test/support/constants';
import { resetTestData } from '@test/support/database';
import { mailGatewayOf } from '@test/support/mail';

function extractCode(text: string): string {
  const match = /\b(\d{6})\b/.exec(text);

  if (!match) {
    throw new Error('Verification code not found');
  }

  return match[1];
}

function wrongCodeFor(actual: string): string {
  return actual === '000000' ? '000001' : '000000';
}

describe('Email verification OTP attempts and brute-force limits (e2e)', () => {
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

  it('should persist failed attempts across errors, lock after 5 tries, and recover on resend', async () => {
    const reg = await registerUser(app);
    const code = extractCode(mailGatewayOf(app).lastMailTo(validRegistration.email)?.text ?? '');
    const wrong = wrongCodeFor(code);

    const concurrentWrong = await Promise.all([
      confirm(reg.cookies, wrong, '198.51.111.1'),
      confirm(reg.cookies, wrong, '198.51.111.2'),
    ]);
    expect(concurrentWrong.every((r) => r.status === HttpStatus.UNPROCESSABLE_ENTITY)).toBe(true);
    const [afterConcurrent] = await db
      .select()
      .from(emailVerificationTokens)
      .where(eq(emailVerificationTokens.userId, reg.body.user.userId));
    expect(afterConcurrent.failedAttempts).toBe(2);

    for (let i = 3; i < EMAIL_VERIFICATION_MAX_ATTEMPTS; i += 1) {
      await confirm(reg.cookies, wrong, `198.51.111.${i}`).expect(HttpStatus.UNPROCESSABLE_ENTITY);
    }

    await confirm(reg.cookies, wrong, '198.51.111.10').expect(HttpStatus.TOO_MANY_REQUESTS);
    const [exhausted] = await db
      .select()
      .from(emailVerificationTokens)
      .where(eq(emailVerificationTokens.userId, reg.body.user.userId));
    expect(exhausted.failedAttempts).toBe(EMAIL_VERIFICATION_MAX_ATTEMPTS);

    await confirm(reg.cookies, code, '198.51.111.11').expect(HttpStatus.TOO_MANY_REQUESTS);

    await db
      .update(emailVerificationTokens)
      .set({ createdAt: new Date(Date.now() - EMAIL_VERIFICATION_RESEND_COOLDOWN_MS - 1000) })
      .where(eq(emailVerificationTokens.userId, reg.body.user.userId));
    await postAuth(app, AUTH_ROUTES.EMAIL_VERIFICATION_RESEND)
      .set(COOKIE_HEADER, reg.cookies)
      .set(CLIENT_IP_HEADER, '198.51.111.12')
      .expect(HttpStatus.OK);

    const nextCode = extractCode(
      mailGatewayOf(app).lastMailTo(validRegistration.email)?.text ?? '',
    );
    await confirm(reg.cookies, nextCode, '198.51.111.13').expect(HttpStatus.OK);
  });

  it('should block multi-IP brute force on confirm with per-user throttle', async () => {
    const reg = await registerUser(app, {
      ...validRegistration,
      email: 'confirm.throttle@example.com',
      phone: '+375291112299',
    });

    for (let i = 0; i < EMAIL_VERIFICATION_CONFIRM_USER_THROTTLE_LIMIT; i += 1) {
      await confirm(reg.cookies, '999999', `198.51.113.${i + 1}`);
    }

    await confirm(reg.cookies, '999999', '198.51.113.200').expect(HttpStatus.TOO_MANY_REQUESTS);
  });
});
