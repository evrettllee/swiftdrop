import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ROLE } from '@/common/enums/role.enum';
import { TOKEN_KIND } from '@/common/enums/token-kind.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { passwordResetTokens, users } from '@/database/schema';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { PasswordRecoveryService } from '@/modules/auth/services/password-recovery.service';
import { SOCKET_ERRORS } from '@/modules/realtime/constants/realtime.constants';
import { insertUser } from '@test/support/admin';
import { createTestApp } from '@test/support/app';
import {
  COOKIE_HEADER,
  getAuth,
  postAuth,
  registerUser,
  sessionCookieHeader,
  validRegistration,
} from '@test/support/auth';
import { CLIENT_IP_HEADER } from '@test/support/constants';
import { resetTestData } from '@test/support/database';
import { sortedStatuses } from '@test/support/http';
import { mailGatewayOf } from '@test/support/mail';
import { listDbUserNotifications } from '@test/support/notifications';
import {
  expireLinks,
  issueLink,
  NEW_PASSWORD,
  postPasswordLink,
} from '@test/support/password-links';
import { connectAppSocket, listenTestApp, waitForDisconnect } from '@test/support/sockets';

function extractLinkToken(text: string): string {
  const match = /\/set-password\/([A-Za-z0-9_-]{43})/.exec(text);

  if (!match) {
    throw new Error('Recovery token not found');
  }

  return match[1];
}

describe('Password recovery sessions and concurrency (e2e)', () => {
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

  it('should allow only one concurrent recovery confirmation and invalidate same-second sessions and sockets', async () => {
    const email = validRegistration.email;
    const { cookies } = await registerUser(app);
    const [user] = await db.select().from(users).where(eq(users.email, email));
    await db
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(users.userId, user.userId));

    const socket = await connectAppSocket(baseUrl, cookies);
    const disconnected = waitForDisconnect(socket);

    await postAuth(app, AUTH_ROUTES.FORGOT_PASSWORD)
      .set(CLIENT_IP_HEADER, '198.51.106.1')
      .send({ email })
      .expect(HttpStatus.OK);
    await app.get(PasswordRecoveryService).waitForIdle();
    const token = extractLinkToken(mailGatewayOf(app).lastMailTo(email)?.text ?? '');

    const resetResponses = await Promise.all([
      postPasswordLink(app, token, NEW_PASSWORD),
      postPasswordLink(app, token, NEW_PASSWORD),
    ]);
    expect(sortedStatuses(resetResponses)).toEqual([HttpStatus.OK, HttpStatus.NOT_FOUND]);
    const winner = resetResponses.find((response) => response.status === HttpStatus.OK);
    const freshCookies = sessionCookieHeader(winner!);

    expect(await disconnected).toBe('io server disconnect');
    await getAuth(app, AUTH_ROUTES.ME).set(COOKIE_HEADER, cookies).expect(HttpStatus.UNAUTHORIZED);
    await postAuth(app, AUTH_ROUTES.REFRESH)
      .set(COOKIE_HEADER, cookies)
      .expect(HttpStatus.UNAUTHORIZED);
    await expect(connectAppSocket(baseUrl, cookies)).rejects.toThrow(SOCKET_ERRORS.UNAUTHORIZED);

    await getAuth(app, AUTH_ROUTES.ME).set(COOKIE_HEADER, freshCookies).expect(HttpStatus.OK);
    const freshSocket = await connectAppSocket(baseUrl, freshCookies);
    freshSocket.close();
    expect(
      await db
        .select()
        .from(passwordResetTokens)
        .where(eq(passwordResetTokens.userId, user.userId)),
    ).toHaveLength(1);
    const notifs = await listDbUserNotifications(db, user.userId);
    expect(notifs.map((item) => item.eventType)).toEqual([
      NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_RECOVERED,
    ]);
  });

  it('should create security_password_recovered once on success and never on failed, expired, or reused attempts', async () => {
    const email = validRegistration.email;
    const unrelatedEmail = 'unrelated.recovery@example.com';
    const reg = await registerUser(app);
    const unrelatedId = await insertUser(db, { role: ROLE.CLIENT, email: unrelatedEmail });
    const userId = reg.body.user.userId;
    await db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.userId, userId));

    const firstToken = await issueLink(app, userId, TOKEN_KIND.RECOVERY, email);
    await postPasswordLink(app, firstToken, 'weak').expect(HttpStatus.BAD_REQUEST);
    expect(await listDbUserNotifications(db, userId)).toHaveLength(0);

    await expireLinks(db, userId);
    await postPasswordLink(app, firstToken, NEW_PASSWORD).expect(HttpStatus.NOT_FOUND);
    expect(await listDbUserNotifications(db, userId)).toHaveLength(0);

    const activeToken = await issueLink(app, userId, TOKEN_KIND.RECOVERY, email);
    await postPasswordLink(app, activeToken, NEW_PASSWORD).expect(HttpStatus.OK);
    await postPasswordLink(app, activeToken, NEW_PASSWORD).expect(HttpStatus.NOT_FOUND);

    const userNotifications = await listDbUserNotifications(db, userId);
    expect(userNotifications.map((item) => item.eventType)).toEqual([
      NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_RECOVERED,
    ]);
    expect(await listDbUserNotifications(db, unrelatedId)).toHaveLength(0);
  });
});
