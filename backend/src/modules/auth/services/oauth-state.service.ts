import { randomBytes, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { OAuthProvider } from '@/common/enums/oauth-provider.enum';
import { OAUTH_STATE_INTENT, type OAuthStateIntent } from '../constants/oauth-link.constants';
import { OAUTH_STATE_BYTES, OAUTH_STATE_ENCODING } from '../constants/oauth.constants';
import { AuthCookiesService } from './auth-cookies.service';

const STATE_COOKIE_SEPARATOR = ':';
const LOGIN_COOKIE_PARTS = 2;
const LINK_COOKIE_PARTS = 4;

export type OAuthStateVerification =
  | { valid: false }
  | { valid: true; intent: typeof OAUTH_STATE_INTENT.LOGIN }
  | { valid: true; intent: typeof OAUTH_STATE_INTENT.LINK; userId: number; sessionHash: string };

@Injectable()
export class OAuthStateService {
  constructor(private readonly authCookiesService: AuthCookiesService) {}

  issue(response: Response, provider: OAuthProvider): string {
    const state = this.generateState();
    this.authCookiesService.setOAuthState(response, provider, state);

    return state;
  }

  issueLink(
    response: Response,
    provider: OAuthProvider,
    userId: number,
    sessionHash: string,
  ): string {
    const state = this.generateState();
    const payload = [OAUTH_STATE_INTENT.LINK, state, String(userId), sessionHash].join(
      STATE_COOKIE_SEPARATOR,
    );
    this.authCookiesService.setOAuthState(response, provider, payload);

    return state;
  }

  verify(request: Request, response: Response, provider: OAuthProvider): boolean {
    return this.verifyWithIntent(request, response, provider).valid;
  }

  verifyWithIntent(
    request: Request,
    response: Response,
    provider: OAuthProvider,
  ): OAuthStateVerification {
    const rawCookie = this.authCookiesService.getOAuthState(request, provider);
    const received = request.query.state;
    this.authCookiesService.clearOAuthState(response, provider);

    if (rawCookie === undefined || typeof received !== 'string') {
      return { valid: false };
    }

    const parsed = this.parseCookiePayload(rawCookie);

    if (!parsed || !this.areEqual(parsed.state, received)) {
      return { valid: false };
    }

    if (parsed.intent === OAUTH_STATE_INTENT.LOGIN) {
      return { valid: true, intent: OAUTH_STATE_INTENT.LOGIN };
    }

    return {
      valid: true,
      intent: OAUTH_STATE_INTENT.LINK,
      userId: parsed.userId,
      sessionHash: parsed.sessionHash,
    };
  }

  private generateState(): string {
    return randomBytes(OAUTH_STATE_BYTES).toString(OAUTH_STATE_ENCODING);
  }

  private parseCookiePayload(rawCookie: string):
    | { intent: typeof OAUTH_STATE_INTENT.LOGIN; state: string }
    | {
        intent: typeof OAUTH_STATE_INTENT.LINK;
        state: string;
        userId: number;
        sessionHash: string;
      }
    | null {
    const parts = rawCookie.split(STATE_COOKIE_SEPARATOR);
    const intent = parts[0] as OAuthStateIntent | undefined;

    if (parts.length === 1 && rawCookie.length > 0) {
      return { intent: OAUTH_STATE_INTENT.LOGIN, state: rawCookie };
    }

    if (intent === OAUTH_STATE_INTENT.LOGIN && parts.length === LOGIN_COOKIE_PARTS && parts[1]) {
      return { intent: OAUTH_STATE_INTENT.LOGIN, state: parts[1] };
    }

    if (intent === OAUTH_STATE_INTENT.LINK && parts.length === LINK_COOKIE_PARTS) {
      const userId = Number(parts[2]);

      if (parts[1] && Number.isInteger(userId) && userId > 0 && parts[3]) {
        return {
          intent: OAUTH_STATE_INTENT.LINK,
          state: parts[1],
          userId,
          sessionHash: parts[3],
        };
      }
    }

    return null;
  }

  private areEqual(first: string, second: string): boolean {
    const left = Buffer.from(first);
    const right = Buffer.from(second);

    return left.length === right.length && timingSafeEqual(left, right);
  }
}
