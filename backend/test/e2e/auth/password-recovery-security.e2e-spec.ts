import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ROLE, type RoleName } from '@/common/enums/role.enum';
import { TOKEN_KIND } from '@/common/enums/token-kind.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { users } from '@/database/schema';
import {
  FORGOT_PASSWORD_EMAIL_THROTTLE_LIMIT,
  FORGOT_PASSWORD_RESPONSE_MESSAGE,
} from '@/modules/auth/constants/password-links.constants';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { PasswordRecoveryService } from '@/modules/auth/services/password-recovery.service';
import { insertUser } from '@test/support/admin';
import { createTestApp } from '@test/support/app';
import { postAuth, registerUser } from '@test/support/auth';
import { CLIENT_IP_HEADER } from '@test/support/constants';
import { resetTestData } from '@test/support/database';
import { mailGatewayOf, waitForMailTo } from '@test/support/mail';
import {
  createInvitedStaff,
  findLinks,
  getPasswordLink,
  INVITED_MANAGER,
  issueLink,
  NEW_PASSWORD,
  postPasswordLink,
} from '@test/support/password-links';
import { waitForFailures } from '@test/support/service-failures';

function extractLinkToken(text: string): string {
  const match = /\/set-password\/([A-Za-z0-9_-]{43})/.exec(text);

  if (!match) {
    throw new Error('Recovery token not found');
  }

  return match[1];
}

describe('Password recovery security (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let ipCounter = 10;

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

  function postForgot(email: string, ip = `198.51.102.${(ipCounter += 1)}`) {
    return postAuth(app, AUTH_ROUTES.FORGOT_PASSWORD).set(CLIENT_IP_HEADER, ip).send({ email });
  }

  async function seedVerified(
    role: RoleName,
    email: string,
    extra: { isBlocked?: boolean; deletedAt?: Date | null } = {},
  ): Promise<number> {
    const userId = await insertUser(db, { role, email, ...extra });
    await db
      .update(users)
      .set({ emailVerifiedAt: new Date(), lastLoginAt: new Date() })
      .where(eq(users.userId, userId));

    return userId;
  }

  it('should return neutral 200 without sending mail for ineligible accounts and unknown emails', async () => {
    const unverified = (await registerUser(app)).body.user;
    await seedVerified(ROLE.ADMIN, 'admin.rec@example.com');
    await seedVerified(ROLE.CLIENT, 'blocked.rec@example.com', { isBlocked: true });
    await seedVerified(ROLE.CLIENT, 'deleted.rec@example.com', { deletedAt: new Date() });
    const invited = await createInvitedStaff(db, ROLE.MANAGER);
    const inviteToken = await issueLink(app, invited.userId, TOKEN_KIND.INVITE);
    mailGatewayOf(app).clearSentMails();

    const targets = [
      'unknown.rec@example.com',
      unverified.email,
      'admin.rec@example.com',
      'blocked.rec@example.com',
      'deleted.rec@example.com',
      INVITED_MANAGER.email,
    ];

    for (const email of targets) {
      const res = await postForgot(email).expect(HttpStatus.OK);
      expect(res.body).toEqual({ message: FORGOT_PASSWORD_RESPONSE_MESSAGE });
    }
    await app.get(PasswordRecoveryService).waitForIdle();

    expect(mailGatewayOf(app).sentMails).toHaveLength(0);
    expect(await findLinks(db, unverified.userId)).toHaveLength(0);
    await getPasswordLink(app, inviteToken).expect(HttpStatus.OK);
  });

  it('should reject recovery links if user becomes blocked, deleted, or changes email', async () => {
    const email = 'identity.change@example.com';
    const userId = await seedVerified(ROLE.CLIENT, email);
    await postForgot(email).expect(HttpStatus.OK);
    const mail = await waitForMailTo(app, email);
    const token = extractLinkToken(mail.text);

    await db
      .update(users)
      .set({ email: 'changed.identity@example.com' })
      .where(eq(users.userId, userId));
    await getPasswordLink(app, token).expect(HttpStatus.NOT_FOUND);
    await postPasswordLink(app, token, NEW_PASSWORD).expect(HttpStatus.NOT_FOUND);

    await db.update(users).set({ email, isBlocked: true }).where(eq(users.userId, userId));
    await getPasswordLink(app, token).expect(HttpStatus.NOT_FOUND);

    await db
      .update(users)
      .set({ isBlocked: false, deletedAt: new Date() })
      .where(eq(users.userId, userId));
    await getPasswordLink(app, token).expect(HttpStatus.NOT_FOUND);
  });

  it('should enforce strict validation, email throttling, IP throttling, and failure tracking', async () => {
    await postAuth(app, AUTH_ROUTES.FORGOT_PASSWORD)
      .set(CLIENT_IP_HEADER, '198.51.103.1')
      .send({ email: 'bad', extra: 1 })
      .expect(HttpStatus.BAD_REQUEST);

    const throttledEmail = 'throttle.check@example.com';
    for (let i = 0; i < FORGOT_PASSWORD_EMAIL_THROTTLE_LIMIT; i += 1) {
      const variant = i % 2 === 0 ? `  ${throttledEmail.toUpperCase()} ` : throttledEmail;
      await postForgot(variant, `198.51.104.${i + 1}`).expect(HttpStatus.OK);
    }
    await postForgot(throttledEmail, '198.51.104.99').expect(HttpStatus.TOO_MANY_REQUESTS);

    const sharedIp = '198.51.105.1';
    for (let i = 0; i < 10; i += 1) {
      await postForgot(`ip.limit.${i}@example.com`, sharedIp).expect(HttpStatus.OK);
    }
    await postForgot('ip.limit.10@example.com', sharedIp).expect(HttpStatus.TOO_MANY_REQUESTS);

    const failEmail = 'smtp.fail.rec@example.com';
    await seedVerified(ROLE.CLIENT, failEmail);
    mailGatewayOf(app).failNextSend();
    const res = await postForgot(failEmail).expect(HttpStatus.OK);
    expect(res.body).toEqual({ message: FORGOT_PASSWORD_RESPONSE_MESSAGE });

    const failures = await waitForFailures(db, 1);
    expect(failures[0]).toMatchObject({ service: 'mail', code: 'send_failed', message: 'EAUTH' });
    expect(JSON.stringify(failures)).not.toContain(failEmail);
    await app.get(PasswordRecoveryService).waitForIdle();
  });
});
