import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { emailVerificationTokens, users } from '@/database/schema';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import {
  EMAIL_VERIFICATION_MAX_ATTEMPTS,
  EMAIL_VERIFICATION_RESEND_COOLDOWN_MS,
} from '@/modules/auth/constants/email-verification.constants';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { PROFILE_ROUTES } from '@/modules/profile/constants/profile.constants';
import { createTestApp } from '@test/support/app';
import { COOKIE_HEADER, postAuth, registerUser, validRegistration } from '@test/support/auth';
import { resetTestData } from '@test/support/database';
import { mailGatewayOf, waitForMailTo } from '@test/support/mail';
import { createRoleSession, extractOtp, getProfile, postProfile } from '@test/support/profile';
import { waitForFailures } from '@test/support/service-failures';

describe('Email change security and edge cases (e2e)', () => {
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

  it('should enforce password auth, conflicts, cooldown, 5-attempt lockout, purpose isolation, cancellation, and SMTP failure', async () => {
    const reg = await registerUser(app);
    const verifyCode = extractOtp(
      mailGatewayOf(app).lastMailTo(validRegistration.email, MAIL_KIND.EMAIL_VERIFICATION)?.text ??
        '',
    );
    const taken = await createRoleSession(app, db, ROLE.MANAGER, '2');

    await postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_REQUEST, reg.cookies)
      .send({ newEmail: 'new.one@example.com', currentPassword: 'WrongPassword1!' })
      .expect(HttpStatus.FORBIDDEN);
    await postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_REQUEST, reg.cookies)
      .send({ newEmail: validRegistration.email, currentPassword: validRegistration.password })
      .expect(HttpStatus.BAD_REQUEST);
    await postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_REQUEST, reg.cookies)
      .send({ newEmail: taken.email, currentPassword: validRegistration.password })
      .expect(HttpStatus.CONFLICT);

    await postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_REQUEST, reg.cookies)
      .send({ newEmail: 'first.target@example.com', currentPassword: validRegistration.password })
      .expect(HttpStatus.OK);

    await postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_CONFIRM, reg.cookies)
      .send({ code: verifyCode })
      .expect(HttpStatus.UNPROCESSABLE_ENTITY);

    await postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_RESEND, reg.cookies).expect(
      HttpStatus.TOO_MANY_REQUESTS,
    );
    await db
      .update(emailVerificationTokens)
      .set({ createdAt: new Date(Date.now() - EMAIL_VERIFICATION_RESEND_COOLDOWN_MS - 1000) })
      .where(eq(emailVerificationTokens.userId, reg.body.user.userId));

    const firstCode = extractOtp(
      (await waitForMailTo(app, 'first.target@example.com', MAIL_KIND.EMAIL_CHANGE)).text,
    );
    await postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_RESEND, reg.cookies).expect(HttpStatus.OK);
    const secondCode = extractOtp(
      (await waitForMailTo(app, 'first.target@example.com', MAIL_KIND.EMAIL_CHANGE)).text,
    );
    if (firstCode !== secondCode) {
      await postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_CONFIRM, reg.cookies)
        .send({ code: firstCode })
        .expect(HttpStatus.UNPROCESSABLE_ENTITY);
    }

    const wrong = secondCode === '000000' ? '000001' : '000000';
    for (let i = 2; i < EMAIL_VERIFICATION_MAX_ATTEMPTS; i += 1) {
      await postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_CONFIRM, reg.cookies)
        .send({ code: wrong })
        .expect(HttpStatus.UNPROCESSABLE_ENTITY);
    }
    await postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_CONFIRM, reg.cookies)
      .send({ code: wrong })
      .expect(HttpStatus.TOO_MANY_REQUESTS);
    await postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_CONFIRM, reg.cookies)
      .send({ code: secondCode })
      .expect(HttpStatus.TOO_MANY_REQUESTS);

    await postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_CANCEL, reg.cookies).expect(HttpStatus.OK);
    expect((await getProfile(app, reg.cookies).expect(HttpStatus.OK)).body).toMatchObject({
      email: validRegistration.email,
      pendingEmailChange: null,
    });

    await postAuth(app, AUTH_ROUTES.EMAIL_VERIFICATION_CONFIRM)
      .set(COOKIE_HEADER, reg.cookies)
      .send({ code: verifyCode })
      .expect(HttpStatus.OK);

    await db
      .update(emailVerificationTokens)
      .set({ createdAt: new Date(Date.now() - EMAIL_VERIFICATION_RESEND_COOLDOWN_MS - 1000) })
      .where(eq(emailVerificationTokens.userId, reg.body.user.userId));
    mailGatewayOf(app).failNextSend();
    await postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_REQUEST, reg.cookies)
      .send({ newEmail: 'smtp.fail@example.com', currentPassword: validRegistration.password })
      .expect(HttpStatus.SERVICE_UNAVAILABLE);
    expect(await waitForFailures(db, 1)).toHaveLength(1);

    await db.update(users).set({ isBlocked: true }).where(eq(users.userId, reg.body.user.userId));
    await postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_CONFIRM, reg.cookies)
      .send({ code: secondCode })
      .expect(HttpStatus.UNAUTHORIZED);
  });
});
