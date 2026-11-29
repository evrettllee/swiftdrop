import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { OAUTH_PROVIDER } from '@/common/enums/oauth-provider.enum';
import { REAUTH_OPERATION } from '@/common/enums/reauth-operation.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { reauthTokens, users } from '@/database/schema';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import {
  REAUTH_MAX_ATTEMPTS,
  REAUTH_RESEND_COOLDOWN_MS,
} from '@/modules/auth/constants/reauth.constants';
import { PROFILE_ROUTES } from '@/modules/profile/constants/profile.constants';
import { createTestApp } from '@test/support/app';
import { resetTestData } from '@test/support/database';
import { sortedStatuses } from '@test/support/http';
import { mailGatewayOf, waitForMailTo } from '@test/support/mail';
import { extractOtp, postProfile } from '@test/support/profile';
import { createOAuthClientSession, issueIdentityReauthGrant } from '@test/support/reauth';
import { waitForFailures } from '@test/support/service-failures';

describe('OAuth reauthentication OTP lifecycle, concurrency, and failure guards (e2e)', () => {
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

  it('should enforce 5-attempt lockout, expiry, resend cooldown without extending deadline, and SMTP failures', async () => {
    const oauth = await createOAuthClientSession(app, OAUTH_PROVIDER.YANDEX);

    await postProfile(app, PROFILE_ROUTES.REAUTH_REQUEST, oauth.cookies)
      .send({ operation: REAUTH_OPERATION.SET_PASSWORD })
      .expect(HttpStatus.OK);
    const firstCode = extractOtp(
      (await waitForMailTo(app, oauth.email, MAIL_KIND.IDENTITY_VERIFICATION)).text,
    );
    const [initialRow] = await db
      .select()
      .from(reauthTokens)
      .where(eq(reauthTokens.userId, oauth.userId));

    await postProfile(app, PROFILE_ROUTES.REAUTH_RESEND, oauth.cookies)
      .send({ operation: REAUTH_OPERATION.SET_PASSWORD })
      .expect(HttpStatus.TOO_MANY_REQUESTS);

    await db
      .update(reauthTokens)
      .set({ createdAt: new Date(Date.now() - REAUTH_RESEND_COOLDOWN_MS - 1000) })
      .where(eq(reauthTokens.userId, oauth.userId));
    await postProfile(app, PROFILE_ROUTES.REAUTH_RESEND, oauth.cookies)
      .send({ operation: REAUTH_OPERATION.SET_PASSWORD })
      .expect(HttpStatus.OK);
    const secondCode = extractOtp(
      (await waitForMailTo(app, oauth.email, MAIL_KIND.IDENTITY_VERIFICATION)).text,
    );
    const rowsAfterResend = await db
      .select()
      .from(reauthTokens)
      .where(eq(reauthTokens.userId, oauth.userId));
    const activeResent = rowsAfterResend.find((r) => r.consumedAt === null);
    expect(activeResent?.expiresAt.getTime()).toBe(initialRow.expiresAt.getTime());

    if (firstCode !== secondCode) {
      await postProfile(app, PROFILE_ROUTES.REAUTH_CONFIRM, oauth.cookies)
        .send({ operation: REAUTH_OPERATION.SET_PASSWORD, code: firstCode })
        .expect(HttpStatus.UNPROCESSABLE_ENTITY);
    }
    const wrong = secondCode === '000000' ? '000001' : '000000';
    for (let i = firstCode !== secondCode ? 2 : 1; i < REAUTH_MAX_ATTEMPTS; i += 1) {
      await postProfile(app, PROFILE_ROUTES.REAUTH_CONFIRM, oauth.cookies)
        .send({ operation: REAUTH_OPERATION.SET_PASSWORD, code: wrong })
        .expect(HttpStatus.UNPROCESSABLE_ENTITY);
    }
    await postProfile(app, PROFILE_ROUTES.REAUTH_CONFIRM, oauth.cookies)
      .send({ operation: REAUTH_OPERATION.SET_PASSWORD, code: wrong })
      .expect(HttpStatus.TOO_MANY_REQUESTS);
    await postProfile(app, PROFILE_ROUTES.REAUTH_CONFIRM, oauth.cookies)
      .send({ operation: REAUTH_OPERATION.SET_PASSWORD, code: secondCode })
      .expect(HttpStatus.TOO_MANY_REQUESTS);

    await db
      .update(reauthTokens)
      .set({ createdAt: new Date(Date.now() - REAUTH_RESEND_COOLDOWN_MS - 1000) })
      .where(eq(reauthTokens.userId, oauth.userId));
    mailGatewayOf(app).failNextSend();
    await postProfile(app, PROFILE_ROUTES.REAUTH_REQUEST, oauth.cookies)
      .send({ operation: REAUTH_OPERATION.END_SESSIONS })
      .expect(HttpStatus.SERVICE_UNAVAILABLE);
    expect(await waitForFailures(db, 1)).toHaveLength(1);
  });

  it('should serialize concurrent confirm/resend and concurrent initial-password creation, and block unverified or inactive accounts', async () => {
    const oauth = await createOAuthClientSession(app, OAUTH_PROVIDER.GOOGLE);
    await postProfile(app, PROFILE_ROUTES.REAUTH_REQUEST, oauth.cookies)
      .send({ operation: REAUTH_OPERATION.SET_PASSWORD })
      .expect(HttpStatus.OK);
    const otp = extractOtp(
      (await waitForMailTo(app, oauth.email, MAIL_KIND.IDENTITY_VERIFICATION)).text,
    );

    await db
      .update(reauthTokens)
      .set({ createdAt: new Date(Date.now() - REAUTH_RESEND_COOLDOWN_MS - 1000) })
      .where(eq(reauthTokens.userId, oauth.userId));
    const raceConfirmResend = await Promise.all([
      postProfile(app, PROFILE_ROUTES.REAUTH_CONFIRM, oauth.cookies).send({
        operation: REAUTH_OPERATION.SET_PASSWORD,
        code: otp,
      }),
      postProfile(app, PROFILE_ROUTES.REAUTH_RESEND, oauth.cookies).send({
        operation: REAUTH_OPERATION.SET_PASSWORD,
      }),
    ]);
    expect(raceConfirmResend.filter((r) => r.status === HttpStatus.OK)).toHaveLength(1);

    await db
      .update(reauthTokens)
      .set({ createdAt: new Date(Date.now() - REAUTH_RESEND_COOLDOWN_MS - 1000) })
      .where(eq(reauthTokens.userId, oauth.userId));
    const { grantCookie } = await issueIdentityReauthGrant(app, oauth.cookies, oauth.email, {
      operation: REAUTH_OPERATION.SET_PASSWORD,
    });
    const concurrentSet = await Promise.all([
      postProfile(app, PROFILE_ROUTES.PASSWORD_INITIAL, `${oauth.cookies}; ${grantCookie}`).send({
        password: 'InitialPass1!',
      }),
      postProfile(app, PROFILE_ROUTES.PASSWORD_INITIAL, `${oauth.cookies}; ${grantCookie}`).send({
        password: 'InitialPass2!',
      }),
    ]);
    expect(sortedStatuses(concurrentSet)).toEqual([HttpStatus.OK, HttpStatus.CONFLICT]);

    const unverified = await createOAuthClientSession(app, OAUTH_PROVIDER.YANDEX, {
      providerUserId: 'yandex-unv',
      email: 'unv.oauth@example.com',
    });
    await db
      .update(users)
      .set({ emailVerifiedAt: null })
      .where(eq(users.userId, unverified.userId));
    await postProfile(app, PROFILE_ROUTES.REAUTH_REQUEST, unverified.cookies)
      .send({ operation: REAUTH_OPERATION.SET_PASSWORD })
      .expect(HttpStatus.FORBIDDEN);

    await db.update(users).set({ isBlocked: true }).where(eq(users.userId, unverified.userId));
    await postProfile(app, PROFILE_ROUTES.REAUTH_REQUEST, unverified.cookies)
      .send({ operation: REAUTH_OPERATION.SET_PASSWORD })
      .expect(HttpStatus.UNAUTHORIZED);
  });
});
