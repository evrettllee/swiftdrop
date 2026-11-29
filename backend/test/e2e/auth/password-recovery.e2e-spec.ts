import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { MS_PER_HOUR, MS_PER_MINUTE } from '@/common/constants/time.constants';
import { ROLE, type RoleName } from '@/common/enums/role.enum';
import { TOKEN_KIND } from '@/common/enums/token-kind.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { passwordResetTokens, users } from '@/database/schema';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import {
  PASSWORD_LINK_TTL_HOURS,
  PASSWORD_RECOVERY_TTL_MINUTES,
} from '@/modules/auth/constants/password-links.constants';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { AuthService } from '@/modules/auth/services/auth.service';
import { PasswordService } from '@/modules/auth/services/password.service';
import { PasswordRecoveryService } from '@/modules/auth/services/password-recovery.service';
import { insertUser } from '@test/support/admin';
import { createTestApp } from '@test/support/app';
import { buildOAuthProfile, postAuth, validRegistration } from '@test/support/auth';
import { CLIENT_IP_HEADER } from '@test/support/constants';
import { resetTestData } from '@test/support/database';
import { mailGatewayOf, waitForMailTo } from '@test/support/mail';
import {
  createInvitedStaff,
  expireLinks,
  findLinks,
  getPasswordLink,
  issueLink,
  NEW_PASSWORD,
  postPasswordLink,
} from '@test/support/password-links';

const BASE_IP = '198.51.101.';

function extractLinkToken(text: string): string {
  const match = /\/set-password\/([A-Za-z0-9_-]{43})/.exec(text);

  if (!match) {
    throw new Error('Recovery token not found in mail');
  }

  return match[1];
}

describe('Password recovery (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let ipCounter = 1;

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

  function requestRecovery(email: string) {
    ipCounter += 1;

    return postAuth(app, AUTH_ROUTES.FORGOT_PASSWORD)
      .set(CLIENT_IP_HEADER, `${BASE_IP}${ipCounter}`)
      .send({ email });
  }

  async function seedVerifiedUser(role: RoleName, email: string): Promise<number> {
    const passwordHash = await app.get(PasswordService).hash(validRegistration.password);
    const userId = await insertUser(db, { role, email, passwordHash });
    await db
      .update(users)
      .set({ emailVerifiedAt: new Date(), lastLoginAt: new Date() })
      .where(eq(users.userId, userId));

    return userId;
  }

  it.each<RoleName>([ROLE.CLIENT, ROLE.COURIER, ROLE.MANAGER])(
    'should recover password with 30-minute recovery link for verified %s',
    async (role) => {
      const email = `${role}.recovery@example.com`;
      const userId = await seedVerifiedUser(role, email);

      await requestRecovery(email).expect(HttpStatus.OK);

      const mail = await waitForMailTo(app, email, MAIL_KIND.PASSWORD_RECOVERY);
      expect(mail.text).toContain('30 минут');
      const token = extractLinkToken(mail.text);
      const [linkRow] = await findLinks(db, userId);
      expect(linkRow.kind).toBe(TOKEN_KIND.RECOVERY);
      expect(linkRow.targetEmail).toBe(email);
      expect(linkRow.expiresAt.getTime() - linkRow.createdAt.getTime()).toBeCloseTo(
        PASSWORD_RECOVERY_TTL_MINUTES * MS_PER_MINUTE,
        -3,
      );

      await getPasswordLink(app, token)
        .expect(HttpStatus.OK)
        .expect(({ body }) =>
          expect(body).toMatchObject({ kind: TOKEN_KIND.RECOVERY, email, role }),
        );
      const [stillUnused] = await findLinks(db, userId);
      expect(stillUnused.usedAt).toBeNull();

      await postPasswordLink(app, token, NEW_PASSWORD).expect(HttpStatus.OK);
      await postAuth(app, AUTH_ROUTES.LOGIN)
        .send({ email, password: validRegistration.password })
        .expect(HttpStatus.UNAUTHORIZED);
      await postAuth(app, AUTH_ROUTES.LOGIN)
        .send({ email, password: NEW_PASSWORD })
        .expect(HttpStatus.OK);
    },
  );

  it('should let a verified OAuth-only account set a password via recovery', async () => {
    const profile = buildOAuthProfile({ email: 'oauth.user@example.com' });
    await app.get(AuthService).loginWithOAuth(profile);

    await requestRecovery(profile.email).expect(HttpStatus.OK);
    const mail = await waitForMailTo(app, profile.email, MAIL_KIND.PASSWORD_RECOVERY);
    const token = extractLinkToken(mail.text);

    await postPasswordLink(app, token, NEW_PASSWORD).expect(HttpStatus.OK);
    await postAuth(app, AUTH_ROUTES.LOGIN)
      .send({ email: profile.email, password: NEW_PASSWORD })
      .expect(HttpStatus.OK);
  });

  it('should replace earlier recovery link and reject expired or reused recovery links', async () => {
    const email = 'replace.recovery@example.com';
    const userId = await seedVerifiedUser(ROLE.CLIENT, email);

    await requestRecovery(email).expect(HttpStatus.OK);
    await app.get(PasswordRecoveryService).waitForIdle();
    const firstToken = extractLinkToken(mailGatewayOf(app).lastMailTo(email)?.text ?? '');

    await requestRecovery(email).expect(HttpStatus.OK);
    await app.get(PasswordRecoveryService).waitForIdle();
    const secondToken = extractLinkToken(mailGatewayOf(app).lastMailTo(email)?.text ?? '');

    await getPasswordLink(app, firstToken).expect(HttpStatus.NOT_FOUND);
    await postPasswordLink(app, firstToken, NEW_PASSWORD).expect(HttpStatus.NOT_FOUND);

    await expireLinks(db, userId);
    await postPasswordLink(app, secondToken, NEW_PASSWORD).expect(HttpStatus.NOT_FOUND);

    await db.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, userId));
    await requestRecovery(email).expect(HttpStatus.OK);
    await app.get(PasswordRecoveryService).waitForIdle();
    const thirdToken = extractLinkToken(mailGatewayOf(app).lastMailTo(email)?.text ?? '');
    await postPasswordLink(app, thirdToken, NEW_PASSWORD).expect(HttpStatus.OK);
    await postPasswordLink(app, thirdToken, NEW_PASSWORD).expect(HttpStatus.NOT_FOUND);
  });

  it('should preserve 72-hour expiration for admin invite and reset links', async () => {
    const invited = await createInvitedStaff(db, ROLE.COURIER);
    await issueLink(app, invited.userId, TOKEN_KIND.INVITE);
    const [inviteRow] = await findLinks(db, invited.userId);
    expect(inviteRow.expiresAt.getTime() - inviteRow.createdAt.getTime()).toBeCloseTo(
      PASSWORD_LINK_TTL_HOURS * MS_PER_HOUR,
      -3,
    );

    const managerId = await seedVerifiedUser(ROLE.MANAGER, 'mgr.ttl@example.com');
    await issueLink(app, managerId, TOKEN_KIND.RESET);
    const [resetRow] = await findLinks(db, managerId);
    expect(resetRow.expiresAt.getTime() - resetRow.createdAt.getTime()).toBeCloseTo(
      PASSWORD_LINK_TTL_HOURS * MS_PER_HOUR,
      -3,
    );
  });
});
