import type { ConfigService } from '@nestjs/config';
import type { CookieOptions, Response } from 'express';
import { OAUTH_PROVIDER } from '@/common/enums/oauth-provider.enum';
import { ENV_KEYS, NODE_ENV_PRODUCTION } from '@/config/env.constants';
import { OAUTH_STATE_COOKIE_PREFIX } from '../constants/oauth.constants';
import { REAUTH_GRANT_COOKIE_NAME } from '../constants/reauth.constants';
import {
  ACCESS_COOKIE_NAME,
  AUTH_COOKIE_SAME_SITE,
  REFRESH_COOKIE_NAME,
} from '../constants/tokens.constants';
import { AuthCookiesService } from './auth-cookies.service';

const NODE_ENV_DEVELOPMENT = 'development';
const SESSION = { accessToken: 'access', refreshToken: 'refresh' };
const OAUTH_STATE = 'oauth-state-value';
const REAUTH_GRANT = 'reauth-grant-value';
const HTTP_APP_URL = 'http://localhost:5173';
const HTTPS_APP_URL = 'https://localhost';

function createService(nodeEnv: string, appUrl?: string): AuthCookiesService {
  const values: Record<string, string | undefined> = {
    [ENV_KEYS.NODE_ENV]: nodeEnv,
    [ENV_KEYS.APP_URL]: appUrl,
  };
  const config: Pick<ConfigService, 'get'> = {
    get: (key: string) => values[key],
  };

  return new AuthCookiesService(config as ConfigService);
}

function captureAllCookies(service: AuthCookiesService): {
  set: Map<string, CookieOptions>;
  cleared: Map<string, CookieOptions>;
} {
  const set = new Map<string, CookieOptions>();
  const cleared = new Map<string, CookieOptions>();
  const response: Pick<Response, 'cookie' | 'clearCookie'> = {
    cookie(name: string, _value: unknown, options?: CookieOptions) {
      set.set(name, options ?? {});

      return this as Response;
    },
    clearCookie(name: string, options?: CookieOptions) {
      cleared.set(name, options ?? {});

      return this as Response;
    },
  };

  service.setSession(response as Response, SESSION);
  service.setOAuthState(response as Response, OAUTH_PROVIDER.GOOGLE, OAUTH_STATE);
  service.setReauthGrant(response as Response, REAUTH_GRANT);
  service.clearSession(response as Response);
  service.clearOAuthState(response as Response, OAUTH_PROVIDER.GOOGLE);

  return { set, cleared };
}

const ALL_COOKIE_NAMES = [
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  `${OAUTH_STATE_COOKIE_PREFIX}${OAUTH_PROVIDER.GOOGLE}`,
  REAUTH_GRANT_COOKIE_NAME,
] as const;

describe('AuthCookiesService', () => {
  it.each([ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME])(
    'should set %s as httpOnly, SameSite and Secure when running in production',
    (name) => {
      const options = captureAllCookies(createService(NODE_ENV_PRODUCTION)).set.get(name);

      expect(options).toEqual(
        expect.objectContaining({ httpOnly: true, sameSite: AUTH_COOKIE_SAME_SITE, secure: true }),
      );
    },
  );

  it.each(ALL_COOKIE_NAMES)(
    'should set and clear %s with Secure when APP_URL uses HTTPS in development',
    (name) => {
      const captured = captureAllCookies(createService(NODE_ENV_DEVELOPMENT, HTTPS_APP_URL));
      const expected = expect.objectContaining({
        httpOnly: true,
        sameSite: AUTH_COOKIE_SAME_SITE,
        secure: true,
      });

      expect(captured.set.get(name)).toEqual(expected);
      expect(captured.cleared.get(name)).toEqual(expected);
    },
  );

  it.each(ALL_COOKIE_NAMES)(
    'should set %s without Secure but still httpOnly when running in HTTP development',
    (name) => {
      const options = captureAllCookies(createService(NODE_ENV_DEVELOPMENT, HTTP_APP_URL)).set.get(
        name,
      );

      expect(options).toEqual(
        expect.objectContaining({ httpOnly: true, sameSite: AUTH_COOKIE_SAME_SITE, secure: false }),
      );
    },
  );
});
