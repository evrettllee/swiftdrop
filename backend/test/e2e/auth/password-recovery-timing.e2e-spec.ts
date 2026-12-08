import { HttpStatus, Logger } from '@nestjs/common';
import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { passwordResetTokens, users } from '@/database/schema';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { FORGOT_PASSWORD_RESPONSE_MESSAGE } from '@/modules/auth/constants/password-links.constants';
import { PasswordRecoveryService } from '@/modules/auth/services/password-recovery.service';
import { insertUser } from '@test/support/admin';
import { createTestApp } from '@test/support/app';
import { postAuth } from '@test/support/auth';
import { CLIENT_IP_HEADER } from '@test/support/constants';
import { resetTestData } from '@test/support/database';
import { mailGatewayOf, waitForMailTo } from '@test/support/mail';

describe('Password recovery async timing and queued eligibility (e2e)', () => {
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

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('should return neutral 200 independent of slow (>300ms) SMTP, sanitize logs, and recheck eligibility', async () => {
    const mailLog: string[] = [];
    jest.spyOn(Logger.prototype, 'log').mockImplementation((msg) => mailLog.push(String(msg)));
    jest.spyOn(Logger.prototype, 'error').mockImplementation((msg) => mailLog.push(String(msg)));

    const eligibleEmail = 'slow.smtp@example.com';
    const eligibleId = await insertUser(db, { role: ROLE.CLIENT, email: eligibleEmail });
    await db
      .update(users)
      .set({ emailVerifiedAt: new Date(), lastLoginAt: new Date() })
      .where(eq(users.userId, eligibleId));

    const blockedQueuedEmail = 'blocked.before.worker@example.com';
    const blockedId = await insertUser(db, { role: ROLE.CLIENT, email: blockedQueuedEmail });
    await db
      .update(users)
      .set({ emailVerifiedAt: new Date(), lastLoginAt: new Date() })
      .where(eq(users.userId, blockedId));

    const gateway = mailGatewayOf(app);
    const originalSend = gateway.send.bind(gateway);
    jest.spyOn(gateway, 'send').mockImplementation(async (message) => {
      await delay(300);
      await originalSend(message);
    });

    const eligibleStart = performance.now();
    const eligibleRes = await postAuth(app, AUTH_ROUTES.FORGOT_PASSWORD)
      .set(CLIENT_IP_HEADER, '198.51.108.1')
      .send({ email: eligibleEmail })
      .expect(HttpStatus.OK);
    const eligibleMs = performance.now() - eligibleStart;

    const unknownStart = performance.now();
    const unknownRes = await postAuth(app, AUTH_ROUTES.FORGOT_PASSWORD)
      .set(CLIENT_IP_HEADER, '198.51.108.2')
      .send({ email: 'slow.unknown@example.com' })
      .expect(HttpStatus.OK);
    const unknownMs = performance.now() - unknownStart;

    expect(eligibleRes.body).toEqual({ message: FORGOT_PASSWORD_RESPONSE_MESSAGE });
    expect(unknownRes.body).toEqual({ message: FORGOT_PASSWORD_RESPONSE_MESSAGE });
    expect(eligibleMs).toBeLessThan(150);
    expect(unknownMs).toBeLessThan(150);
    expect(gateway.lastMailTo(eligibleEmail)).toBeUndefined();

    const mail = await waitForMailTo(app, eligibleEmail);
    expect(mailLog.join('\n')).not.toContain(eligibleEmail);
    expect(mailLog.join('\n')).not.toContain('set-password');

    let holdGate!: () => void;
    const hold = new Promise<void>((resolve) => {
      holdGate = resolve;
    });
    jest.spyOn(gateway, 'send').mockImplementation(async (message) => {
      await hold;
      await originalSend(message);
    });

    await postAuth(app, AUTH_ROUTES.FORGOT_PASSWORD)
      .set(CLIENT_IP_HEADER, '198.51.108.3')
      .send({ email: eligibleEmail })
      .expect(HttpStatus.OK);
    await postAuth(app, AUTH_ROUTES.FORGOT_PASSWORD)
      .set(CLIENT_IP_HEADER, '198.51.108.4')
      .send({ email: eligibleEmail })
      .expect(HttpStatus.OK);
    await postAuth(app, AUTH_ROUTES.FORGOT_PASSWORD)
      .set(CLIENT_IP_HEADER, '198.51.108.5')
      .send({ email: blockedQueuedEmail })
      .expect(HttpStatus.OK);

    await db.update(users).set({ isBlocked: true }).where(eq(users.userId, blockedId));
    holdGate();
    await app.get(PasswordRecoveryService).waitForIdle();

    expect(gateway.lastMailTo(blockedQueuedEmail)).toBeUndefined();
    expect(
      await db.select().from(passwordResetTokens).where(eq(passwordResetTokens.userId, blockedId)),
    ).toHaveLength(0);
    expect(mail.text).toContain('30 минут');
  });
});
