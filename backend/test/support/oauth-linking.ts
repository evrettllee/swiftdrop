import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Response } from 'express';
import { CSRF_HEADER_NAME, CSRF_HEADER_VALUE } from '@/common/constants/csrf.constants';
import { REAUTH_OPERATION } from '@/common/enums/reauth-operation.enum';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import { OAUTH_LINK_PENDING_COOKIE_NAME } from '@/modules/auth/constants/oauth-link.constants';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { OAuthLinkService } from '@/modules/auth/services/oauth-link.service';
import { OAuthService } from '@/modules/auth/services/oauth.service';
import type { OAuthProfile } from '@/modules/auth/types/auth.types';
import { PROFILE_ROUTES } from '@/modules/profile/constants/profile.constants';
import request from 'supertest';
import { COOKIE_HEADER, getSetCookies, postAuth } from './auth';
import { mailGatewayOf } from './mail';

const OTP_CODE_REGEX = /\b(\d{6})\b/;

export function extractCookiePair(setCookies: string[], name: string): string {
  const match = setCookies.find((item) => item.startsWith(`${name}=`));
  return match ? match.split(';')[0] : '';
}

export function extractOtpFromMail(text: string): string {
  const match = OTP_CODE_REGEX.exec(text);
  if (!match) {
    throw new Error('OTP code not found in mail');
  }
  return match[1];
}

export async function issuePendingLinkCookie(
  oauthService: OAuthService,
  oauthLinkService: OAuthLinkService,
  profile: OAuthProfile,
): Promise<string> {
  const attempt = await oauthService.resolveLoginAttempt(profile);
  if (attempt.kind !== 'pending_link') {
    throw new Error(`Expected pending_link, got ${attempt.kind}`);
  }

  let cookieHeader = '';
  const fakeResponse = {
    cookie(name: string, value: string) {
      if (name === OAUTH_LINK_PENDING_COOKIE_NAME) {
        cookieHeader = `${name}=${encodeURIComponent(value)}`;
      }
      return this;
    },
  } as unknown as Response;

  await oauthLinkService.createPendingLink(fakeResponse, attempt.user, profile);
  return cookieHeader;
}

export async function confirmPendingLinkByOtp(
  app: NestExpressApplication,
  cookieHeader: string,
  email: string,
) {
  await postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_REQUEST)
    .set(COOKIE_HEADER, cookieHeader)
    .expect(HttpStatus.OK);
  const mail = mailGatewayOf(app).lastMailTo(email, MAIL_KIND.IDENTITY_VERIFICATION);

  return postAuth(app, AUTH_ROUTES.OAUTH_LINK_OTP_CONFIRM)
    .set(COOKIE_HEADER, cookieHeader)
    .send({ code: extractOtpFromMail(mail!.text) })
    .expect(HttpStatus.OK);
}

export async function obtainOAuthReauthGrant(
  app: NestExpressApplication,
  accessCookie: string,
  email: string,
  operation:
    | typeof REAUTH_OPERATION.LINK_OAUTH
    | typeof REAUTH_OPERATION.UNLINK_OAUTH = REAUTH_OPERATION.UNLINK_OAUTH,
): Promise<string> {
  await request(app.getHttpServer())
    .post(`/api/${PROFILE_ROUTES.BASE}/${PROFILE_ROUTES.REAUTH_REQUEST}`)
    .set(CSRF_HEADER_NAME, CSRF_HEADER_VALUE)
    .set(COOKIE_HEADER, accessCookie)
    .send({ operation })
    .expect(HttpStatus.OK);

  const mail = mailGatewayOf(app).lastMailTo(email, MAIL_KIND.IDENTITY_VERIFICATION);
  const code = extractOtpFromMail(mail!.text);
  const confirm = await request(app.getHttpServer())
    .post(`/api/${PROFILE_ROUTES.BASE}/${PROFILE_ROUTES.REAUTH_CONFIRM}`)
    .set(CSRF_HEADER_NAME, CSRF_HEADER_VALUE)
    .set(COOKIE_HEADER, accessCookie)
    .send({ operation, code })
    .expect(HttpStatus.OK);

  return extractCookiePair(getSetCookies(confirm), 'reauth_grant');
}
