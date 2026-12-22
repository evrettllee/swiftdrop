import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq, isNull } from 'drizzle-orm';
import { OAUTH_PROVIDER } from '@/common/enums/oauth-provider.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { oauthLinkRequests, users } from '@/database/schema';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { OAuthLinkOtpService } from '@/modules/auth/services/oauth-link-otp.service';
import { OAuthLinkService } from '@/modules/auth/services/oauth-link.service';
import { OAuthService } from '@/modules/auth/services/oauth.service';
import { createTestApp } from '@test/support/app';
import {
  buildOAuthProfile,
  COOKIE_HEADER,
  postAuth,
  registerUser,
  validRegistration,
} from '@test/support/auth';
import { resetTestData } from '@test/support/database';
import { mailGatewayOf } from '@test/support/mail';
import { extractOtpFromMail, issuePendingLinkCookie } from '@test/support/oauth-linking';

function createDeferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  return {
    promise: new Promise<void>((res, rej) => ([resolve, reject] = [res, rej])),
    resolve: () => resolve(),
    reject: (e: Error) => reject(e),
  };
}

describe('OAuth link initial OTP concurrency and delayed SMTP failure (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let oauthService: OAuthService;
  let oauthLinkService: OAuthLinkService;
  let otpService: OAuthLinkOtpService;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DRIZZLE);
    oauthService = app.get(OAuthService);
    oauthLinkService = app.get(OAuthLinkService);
    otpService = app.get(OAuthLinkOtpService);
  });

  beforeEach(async () => {
    await resetTestData(db);
    mailGatewayOf(app).clearSentMails();
  });

  afterAll(async () => app.close());

  async function seedVerified(email: string, phone: string): Promise<number> {
    const reg = await registerUser(app, { ...validRegistration, email, phone });
    await db
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(users.userId, reg.body.user.userId));
    return reg.body.user.userId as number;
  }

  const activeRows = () =>
    db.select().from(oauthLinkRequests).where(isNull(oauthLinkRequests.consumedAt));
  const otpMailCount = (email: string) =>
    mailGatewayOf(app).sentMails.filter(
      (m) => m.to === email && m.kind === MAIL_KIND.IDENTITY_VERIFICATION,
    ).length;
  const rewindSent = (id: number) =>
    db
      .update(oauthLinkRequests)
      .set({ otpSentAt: new Date(Date.now() - 65_000) })
      .where(eq(oauthLinkRequests.linkRequestId, id));

  it('should send only one code under concurrent initial delivery and overlapping resend', async () => {
    const email = 'conc.init@gmail.com';
    const userId = await seedVerified(email, '+375291001122');
    const [inserted] = await db
      .insert(oauthLinkRequests)
      .values({
        tokenHash: 'a'.repeat(64),
        browserBindingHash: 'b'.repeat(64),
        userId,
        provider: OAUTH_PROVIDER.GOOGLE,
        providerUserId: 'conc-init-uid',
        sourceEmail: email,
        confirmationMethod: 'otp',
        expiresAt: new Date(Date.now() + 600_000),
      })
      .returning();

    await Promise.all([
      otpService.deliverInitialOtpBestEffort(inserted.linkRequestId),
      otpService.deliverInitialOtpBestEffort(inserted.linkRequestId),
    ]);
    expect(otpMailCount(email)).toBe(1);

    const cookie = await issuePendingLinkCookie(
      oauthService,
      oauthLinkService,
      buildOAuthProfile({ provider: OAUTH_PROVIDER.YANDEX, providerUserId: 'conc-dup-1', email }),
    );
    const [active] = await activeRows();
    await rewindSent(active.linkRequestId);
    const before = otpMailCount(email);
    const [, resendStatus] = await Promise.all([
      otpService.deliverInitialOtpBestEffort(active.linkRequestId),
      postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_REQUEST)
        .set(COOKIE_HEADER, cookie)
        .then((r) => r.status),
    ]);
    expect([HttpStatus.OK, HttpStatus.BAD_REQUEST]).toContain(resendStatus);
    expect(otpMailCount(email) - before).toBe(1);
  });

  it('should keep one active row on duplicate callbacks and ignore delayed SMTP failure', async () => {
    const email = 'conc.delay@gmail.com';
    const userId = await seedVerified(email, '+375291003344');
    const profile = buildOAuthProfile({
      provider: OAUTH_PROVIDER.GOOGLE,
      providerUserId: 'conc-dup-cb',
      email,
    });
    await Promise.all([
      issuePendingLinkCookie(oauthService, oauthLinkService, profile),
      issuePendingLinkCookie(oauthService, oauthLinkService, profile),
    ]);
    expect(await activeRows()).toHaveLength(1);

    const cookie = await issuePendingLinkCookie(oauthService, oauthLinkService, profile);
    const [row1] = await activeRows();
    await rewindSent(row1.linkRequestId);
    const gateway = mailGatewayOf(app);
    const originalSend = gateway.send.bind(gateway);
    const [started, slow] = [createDeferred(), createDeferred()];
    const sendSpy = jest.spyOn(gateway, 'send').mockImplementationOnce(() => {
      started.resolve();
      return slow.promise;
    });

    const slowReq = postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_REQUEST)
      .set(COOKIE_HEADER, cookie)
      .then((r) => r.status);
    await started.promise;
    await rewindSent(row1.linkRequestId);
    sendSpy.mockImplementation(originalSend);
    await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_REQUEST)
      .set(COOKIE_HEADER, cookie)
      .expect(HttpStatus.OK);
    const newerOtp = extractOtpFromMail(gateway.lastMailTo(email)!.text);

    slow.reject(new Error('Delayed SMTP timeout'));
    expect(await slowReq).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    sendSpy.mockRestore();

    const confirm = await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_CONFIRM)
      .set(COOKIE_HEADER, cookie)
      .send({ code: newerOtp })
      .expect(HttpStatus.OK);
    expect(confirm.body.user.userId).toBe(userId);
  });
});
