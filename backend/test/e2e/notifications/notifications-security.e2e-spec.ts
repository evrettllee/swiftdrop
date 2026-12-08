import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { REAUTH_OPERATION } from '@/common/enums/reauth-operation.enum';
import { ROLE } from '@/common/enums/role.enum';
import { TOKEN_KIND } from '@/common/enums/token-kind.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { NotificationsService } from '@/modules/notifications/services/notifications.service';
import { PROFILE_ROUTES } from '@/modules/profile/constants/profile.constants';
import { createAdmin } from '@test/support/admin';
import { postEndSessions, postPasswordReset } from '@test/support/admin-access';
import { createTestApp } from '@test/support/app';
import {
  COOKIE_HEADER,
  postAuth,
  registerUser,
  sessionCookieHeader,
  validRegistration,
} from '@test/support/auth';
import { resetTestData } from '@test/support/database';
import { waitForMailTo } from '@test/support/mail';
import { getNotifications, listDbUserNotifications } from '@test/support/notifications';
import { issueLink, NEW_PASSWORD, postPasswordLink } from '@test/support/password-links';
import { createRoleSession, extractOtp, postProfile } from '@test/support/profile';
import { createOAuthClientSession, issueIdentityReauthGrant } from '@test/support/reauth';
import { patchMySettings } from '@test/support/user-settings';

describe('Mandatory security notifications across auth, profile, and admin (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetTestData(db);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should persist mandatory security notifications across all flows and roll back on insert error', async () => {
    const reg = await registerUser(app);
    const verifyMail = await waitForMailTo(app, reg.body.user.email, MAIL_KIND.EMAIL_VERIFICATION);
    await postAuth(app, AUTH_ROUTES.EMAIL_VERIFICATION_CONFIRM)
      .set(COOKIE_HEADER, reg.cookies)
      .send({ code: extractOtp(verifyMail.text) })
      .expect(HttpStatus.OK);

    await patchMySettings(app, reg.cookies)
      .send({ notifications: { orders: false, payments: false, chat: false, support: false } })
      .expect(HttpStatus.OK);

    const changePwdRes = await postProfile(app, PROFILE_ROUTES.PASSWORD_CHANGE, reg.cookies)
      .send({ currentPassword: validRegistration.password, newPassword: NEW_PASSWORD })
      .expect(HttpStatus.OK);
    const cookiesAfterPwd = sessionCookieHeader(changePwdRes);

    const endSessionsRes = await postProfile(
      app,
      PROFILE_ROUTES.SESSIONS_END_OTHERS,
      cookiesAfterPwd,
    )
      .send({ currentPassword: NEW_PASSWORD })
      .expect(HttpStatus.OK);
    const cookiesAfterEnd = sessionCookieHeader(endSessionsRes);

    const targetEmail = 'changed.client@example.com';
    await postProfile(app, PROFILE_ROUTES.EMAIL_CHANGE_REQUEST, cookiesAfterEnd)
      .send({ currentPassword: NEW_PASSWORD, newEmail: targetEmail })
      .expect(HttpStatus.OK);
    const emailMail = await waitForMailTo(app, targetEmail, MAIL_KIND.EMAIL_CHANGE);
    const confirmEmailRes = await postProfile(
      app,
      PROFILE_ROUTES.EMAIL_CHANGE_CONFIRM,
      cookiesAfterEnd,
    )
      .send({ code: extractOtp(emailMail.text) })
      .expect(HttpStatus.OK);
    const latestCookies = sessionCookieHeader(confirmEmailRes);

    jest
      .spyOn(app.get(NotificationsService), 'createInTx')
      .mockRejectedValueOnce(new Error('persist failed'));
    await postProfile(app, PROFILE_ROUTES.SESSIONS_END_OTHERS, latestCookies)
      .send({ currentPassword: NEW_PASSWORD })
      .expect(HttpStatus.INTERNAL_SERVER_ERROR);
    await getNotifications(app, latestCookies).expect(HttpStatus.OK);

    const recoveryToken = await issueLink(
      app,
      reg.body.user.userId,
      TOKEN_KIND.RECOVERY,
      targetEmail,
    );
    await postPasswordLink(app, recoveryToken, 'RecoverPass1!').expect(HttpStatus.OK);
    await getNotifications(app, latestCookies).expect(HttpStatus.UNAUTHORIZED);

    const freshLogin = await postAuth(app, AUTH_ROUTES.LOGIN)
      .send({ email: targetEmail, password: 'RecoverPass1!' })
      .expect(HttpStatus.OK);
    const freshNotifications = await getNotifications(app, sessionCookieHeader(freshLogin)).expect(
      HttpStatus.OK,
    );
    expect(freshNotifications.body.items.length).toBeGreaterThanOrEqual(5);

    const oauth = await createOAuthClientSession(app);
    const grant = await issueIdentityReauthGrant(app, oauth.cookies, oauth.email, {
      operation: REAUTH_OPERATION.SET_PASSWORD,
    });
    await postProfile(
      app,
      PROFILE_ROUTES.PASSWORD_INITIAL,
      `${oauth.cookies}; ${grant.grantCookie}`,
    )
      .send({ password: NEW_PASSWORD })
      .expect(HttpStatus.OK);

    const admin = await createAdmin(app, db);
    const manager = await createRoleSession(app, db, ROLE.MANAGER, '1');
    await postEndSessions(app, admin, manager.userId).expect(HttpStatus.OK);
    await postPasswordReset(app, admin, manager.userId).expect(HttpStatus.OK);

    const clientEvents = (await listDbUserNotifications(db, reg.body.user.userId)).map(
      (row) => row.eventType,
    );
    expect(clientEvents).toEqual(
      expect.arrayContaining([
        NOTIFICATION_EVENT_TYPE.SECURITY_EMAIL_VERIFIED,
        NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_CHANGED,
        NOTIFICATION_EVENT_TYPE.SECURITY_SESSIONS_REVOKED,
        NOTIFICATION_EVENT_TYPE.SECURITY_EMAIL_CHANGED,
        NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_RECOVERED,
      ]),
    );
    expect((await listDbUserNotifications(db, oauth.userId)).map((row) => row.eventType)).toEqual([
      NOTIFICATION_EVENT_TYPE.SECURITY_INITIAL_PASSWORD_SET,
    ]);
    expect((await listDbUserNotifications(db, manager.userId)).map((row) => row.eventType)).toEqual(
      expect.arrayContaining([
        NOTIFICATION_EVENT_TYPE.SECURITY_ADMIN_SESSIONS_REVOKED,
        NOTIFICATION_EVENT_TYPE.SECURITY_ADMIN_PASSWORD_RESET,
      ]),
    );
  });
});
