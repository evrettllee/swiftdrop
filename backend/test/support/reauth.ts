import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { OAUTH_PROVIDER, type OAuthProvider } from '@/common/enums/oauth-provider.enum';
import type { ReauthOperation } from '@/common/enums/reauth-operation.enum';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import { REAUTH_GRANT_COOKIE_NAME } from '@/modules/auth/constants/reauth.constants';
import { AuthService } from '@/modules/auth/services/auth.service';
import type { OAuthProfile } from '@/modules/auth/types/auth.types';
import { PROFILE_ROUTES } from '@/modules/profile/constants/profile.constants';
import { accessCookie, buildOAuthProfile, extractCookieValue, refreshCookie } from './auth';
import { waitForMailTo } from './mail';
import { extractOtp, postProfile } from './profile';

export async function createOAuthClientSession(
  app: NestExpressApplication,
  provider: OAuthProvider = OAUTH_PROVIDER.GOOGLE,
  overrides: Partial<OAuthProfile> = {},
) {
  const email = overrides.email ?? `oauth.${provider}@example.com`;
  const result = await app.get(AuthService).loginWithOAuth(
    buildOAuthProfile({
      provider,
      providerUserId: `${provider}-oauth-1`,
      email,
      ...overrides,
    }),
  );

  return {
    userId: result.user.userId,
    email: result.user.email,
    accessToken: result.accessToken,
    refreshToken: result.refreshToken,
    cookies: `${accessCookie(result.accessToken)}; ${refreshCookie(result.refreshToken)}`,
  };
}

export async function issueIdentityReauthGrant(
  app: NestExpressApplication,
  cookies: string,
  userEmail: string,
  scope: { operation: ReauthOperation; targetEmail?: string },
): Promise<{ grantCookie: string; code: string }> {
  await postProfile(app, PROFILE_ROUTES.REAUTH_REQUEST, cookies).send(scope).expect(HttpStatus.OK);

  const mail = await waitForMailTo(app, userEmail, MAIL_KIND.IDENTITY_VERIFICATION);
  const code = extractOtp(mail.text);

  const confirmRes = await postProfile(app, PROFILE_ROUTES.REAUTH_CONFIRM, cookies)
    .send({ ...scope, code })
    .expect(HttpStatus.OK);
  const grantValue = extractCookieValue(confirmRes, REAUTH_GRANT_COOKIE_NAME);

  return { grantCookie: `${REAUTH_GRANT_COOKIE_NAME}=${grantValue}`, code };
}
