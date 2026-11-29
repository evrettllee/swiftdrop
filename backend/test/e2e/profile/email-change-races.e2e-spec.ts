import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { users } from '@/database/schema';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import { EMAIL_VERIFICATION_RESEND_COOLDOWN_MS } from '@/modules/auth/constants/email-verification.constants';
import { emailVerificationTokens } from '@/database/schema';
import { PROFILE_ROUTES } from '@/modules/profile/constants/profile.constants';
import { validRegistration } from '@test/support/auth';
import { createTestApp } from '@test/support/app';
import { resetTestData } from '@test/support/database';
import { sortedStatuses } from '@test/support/http';
import { mailGatewayOf, waitForMailTo } from '@test/support/mail';
import { createRoleSession, extractOtp, postProfile } from '@test/support/profile';

describe('Email change concurrency and target claim races (e2e)', () => {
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

  it('should allow only one user to claim a contested target email on confirm', async () => {
    const userA = await createRoleSession(app, db, ROLE.CLIENT, '1');
    const userB = await createRoleSession(app, db, ROLE.CLIENT, '2');
    const sharedTarget = 'contested.target@example.com';

    await postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_REQUEST, userA.cookies)
      .send({ newEmail: sharedTarget, currentPassword: validRegistration.password })
      .expect(HttpStatus.OK);
    const codeA = extractOtp((await waitForMailTo(app, sharedTarget, MAIL_KIND.EMAIL_CHANGE)).text);

    mailGatewayOf(app).clearSentMails();
    await postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_REQUEST, userB.cookies)
      .send({ newEmail: sharedTarget, currentPassword: validRegistration.password })
      .expect(HttpStatus.OK);
    const codeB = extractOtp((await waitForMailTo(app, sharedTarget, MAIL_KIND.EMAIL_CHANGE)).text);

    const results = await Promise.all([
      postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_CONFIRM, userA.cookies).send({ code: codeA }),
      postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_CONFIRM, userB.cookies).send({ code: codeB }),
    ]);

    expect(sortedStatuses(results)).toEqual([HttpStatus.OK, HttpStatus.CONFLICT]);
    expect(await db.select().from(users).where(eq(users.email, sharedTarget))).toHaveLength(1);
  });

  it('should serialize concurrent confirm and resend requests cleanly', async () => {
    const user = await createRoleSession(app, db, ROLE.MANAGER, '3');
    const target = 'race.resend@example.com';

    await postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_REQUEST, user.cookies)
      .send({ newEmail: target, currentPassword: validRegistration.password })
      .expect(HttpStatus.OK);
    const code = extractOtp((await waitForMailTo(app, target, MAIL_KIND.EMAIL_CHANGE)).text);

    await db
      .update(emailVerificationTokens)
      .set({ createdAt: new Date(Date.now() - EMAIL_VERIFICATION_RESEND_COOLDOWN_MS - 1000) })
      .where(eq(emailVerificationTokens.userId, user.userId));

    const results = await Promise.all([
      postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_CONFIRM, user.cookies).send({ code }),
      postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_RESEND, user.cookies),
    ]);

    expect(results.filter((res) => res.status === HttpStatus.OK).length).toBe(1);
  });
});
