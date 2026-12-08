import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { OAUTH_PROVIDER } from '@/common/enums/oauth-provider.enum';
import { ROLE, ROLE_NAMES, type RoleName } from '@/common/enums/role.enum';
import { TOKEN_KIND } from '@/common/enums/token-kind.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { passwordResetTokens, userOauthAccounts } from '@/database/schema';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { PasswordRecoveryService } from '@/modules/auth/services/password-recovery.service';
import { PROFILE_ROUTES } from '@/modules/profile/constants/profile.constants';
import { SOCKET_ERRORS } from '@/modules/realtime/constants/realtime.constants';
import { createTestApp } from '@test/support/app';
import {
  COOKIE_HEADER,
  getAuth,
  postAuth,
  sessionCookieHeader,
  validRegistration,
} from '@test/support/auth';
import { resetTestData } from '@test/support/database';
import { mailGatewayOf, waitForMailTo } from '@test/support/mail';
import { getPasswordLink } from '@test/support/password-links';
import { createRoleSession, extractOtp, getProfile, postProfile } from '@test/support/profile';
import { connectAppSocket, listenTestApp, waitForDisconnect } from '@test/support/sockets';

function extractLinkToken(text: string): string {
  const match = /\/set-password\/([A-Za-z0-9_-]{43})/.exec(text);
  if (!match) {
    throw new Error('Recovery token not found');
  }

  return match[1];
}

describe('Verified email address change lifecycle (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let baseUrl: string;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DRIZZLE);
    baseUrl = await listenTestApp(app);
  });

  beforeEach(async () => {
    await resetTestData(db);
    mailGatewayOf(app).clearSentMails();
  });

  afterAll(async () => {
    await app.close();
  });

  it.each<RoleName>(ROLE_NAMES)(
    'should change email with 6-digit OTP for %s, keep old email active until confirmed, and revoke old sessions',
    async (role) => {
      const session = await createRoleSession(app, db, role);
      const nextEmail = `${role}.changed@example.com`;
      if (role === ROLE.CLIENT) {
        await db.insert(userOauthAccounts).values({
          userId: session.userId,
          provider: OAUTH_PROVIDER.GOOGLE,
          providerUserId: 'linked-google-id',
        });
        await postAuth(app, AUTH_ROUTES.FORGOT_PASSWORD)
          .send({ email: session.email })
          .expect(HttpStatus.OK);
        await app.get(PasswordRecoveryService).waitForIdle();
      }
      const oldSocket = await connectAppSocket(baseUrl, session.cookies);
      const disconnected = waitForDisconnect(oldSocket);

      const reqRes = await postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_REQUEST, session.cookies)
        .send({
          newEmail: `  ${nextEmail.toUpperCase()} `,
          currentPassword: validRegistration.password,
        })
        .expect(HttpStatus.OK);
      expect(reqRes.body.pendingEmailChange.targetEmail).toBe(nextEmail);
      expect((await getProfile(app, session.cookies).expect(HttpStatus.OK)).body.email).toBe(
        session.email,
      );

      const otpMail = await waitForMailTo(app, nextEmail, MAIL_KIND.EMAIL_CHANGE);
      expect(mailGatewayOf(app).lastMailTo(session.email, MAIL_KIND.EMAIL_CHANGE)).toBeUndefined();
      const code = extractOtp(otpMail.text);

      const confirmRes = await postProfile(
        app,
        PROFILE_ROUTES.EMAIL_CHANGE_CONFIRM,
        session.cookies,
      )
        .send({ code })
        .expect(HttpStatus.OK);
      expect(confirmRes.body).toMatchObject({
        email: nextEmail,
        emailVerified: true,
        pendingEmailChange: null,
      });

      const freshCookies = sessionCookieHeader(confirmRes);
      expect(await disconnected).toBe('io server disconnect');
      await getAuth(app, AUTH_ROUTES.ME)
        .set(COOKIE_HEADER, session.cookies)
        .expect(HttpStatus.UNAUTHORIZED);
      await postAuth(app, AUTH_ROUTES.REFRESH)
        .set(COOKIE_HEADER, session.cookies)
        .expect(HttpStatus.UNAUTHORIZED);
      await expect(connectAppSocket(baseUrl, session.cookies)).rejects.toThrow(
        SOCKET_ERRORS.UNAUTHORIZED,
      );

      await getProfile(app, freshCookies).expect(HttpStatus.OK);
      const alertMail = await waitForMailTo(app, session.email, MAIL_KIND.SECURITY_ALERT);
      expect(alertMail.text).toContain('изменён');
      expect(alertMail.text).not.toContain(nextEmail);

      if (role === ROLE.CLIENT) {
        const recMail = mailGatewayOf(app).lastMailTo(session.email, MAIL_KIND.PASSWORD_RECOVERY);
        await getPasswordLink(app, extractLinkToken(recMail?.text ?? '')).expect(
          HttpStatus.NOT_FOUND,
        );
        const [recRow] = await db
          .select()
          .from(passwordResetTokens)
          .where(eq(passwordResetTokens.userId, session.userId));
        expect(recRow.kind).toBe(TOKEN_KIND.RECOVERY);
        expect(recRow.usedAt).not.toBeNull();
        expect(confirmRes.body.oauthProviders).toEqual([OAUTH_PROVIDER.GOOGLE]);
      }
    },
  );
});
