import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  mixin,
  type Type,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { Response } from 'express';
import { OAUTH_PROVIDER, type OAuthProvider } from '@/common/enums/oauth-provider.enum';
import {
  GOOGLE_STRATEGY_NAME,
  OAUTH_ERROR_MESSAGES,
  YANDEX_STRATEGY_NAME,
} from '../constants/oauth.constants';
import { AuthCookiesService } from '../services/auth-cookies.service';
import { OAuthProfileLinkService } from '../services/oauth-profile-link.service';
import { OAuthStateService } from '../services/oauth-state.service';
import type { AuthenticatedRequest, AuthUser, OAuthRequest } from '../types/auth.types';
import { hashOpaqueToken } from '../utils/opaque-token';

export function createOAuthInitiateGuard(
  strategyName: string,
  provider: OAuthProvider,
): Type<CanActivate> {
  @Injectable()
  class OAuthInitiateGuard extends AuthGuard(strategyName) {
    constructor(@Inject(OAuthStateService) private readonly oauthStateService: OAuthStateService) {
      super();
    }

    getAuthenticateOptions(context: ExecutionContext): { state: string } {
      const response = context.switchToHttp().getResponse<Response>();
      return { state: this.oauthStateService.issue(response, provider) };
    }
  }

  return mixin(OAuthInitiateGuard);
}

export function createOAuthLinkGuard(
  strategyName: string,
  provider: OAuthProvider,
): Type<CanActivate> {
  @Injectable()
  class OAuthLinkGuard extends AuthGuard(strategyName) {
    constructor(
      @Inject(OAuthStateService) private readonly oauthStateService: OAuthStateService,
      @Inject(AuthCookiesService) private readonly authCookiesService: AuthCookiesService,
      @Inject(OAuthProfileLinkService)
      private readonly oauthProfileLinkService: OAuthProfileLinkService,
    ) {
      super();
    }

    async canActivate(context: ExecutionContext): Promise<boolean> {
      const http = context.switchToHttp();
      const request = http.getRequest<AuthenticatedRequest & { user?: AuthUser }>();
      const rawInit = this.authCookiesService.getOAuthLinkInit(request);
      this.authCookiesService.clearOAuthLinkInit(http.getResponse<Response>());
      await this.oauthProfileLinkService.assertValidLinkInitToken(
        rawInit,
        provider,
        request.user?.userId,
        request.authSessionId,
      );
      return Boolean(await super.canActivate(context));
    }

    getAuthenticateOptions(context: ExecutionContext): { state: string } {
      const http = context.switchToHttp();
      const request = http.getRequest<AuthenticatedRequest & { user: AuthUser }>();
      return {
        state: this.oauthStateService.issueLink(
          http.getResponse<Response>(),
          provider,
          request.user.userId,
          hashOpaqueToken(request.authSessionId ?? ''),
        ),
      };
    }
  }

  return mixin(OAuthLinkGuard);
}

export function createOAuthCallbackGuard(
  strategyName: string,
  provider: OAuthProvider,
): Type<CanActivate> {
  @Injectable()
  class OAuthCallbackGuard extends AuthGuard(strategyName) {
    constructor(@Inject(OAuthStateService) private readonly oauthStateService: OAuthStateService) {
      super();
    }

    canActivate(context: ExecutionContext) {
      const http = context.switchToHttp();
      const request = http.getRequest<OAuthRequest>();
      const verification = this.oauthStateService.verifyWithIntent(
        request,
        http.getResponse<Response>(),
        provider,
      );
      if (!verification.valid) {
        throw new UnauthorizedException(OAUTH_ERROR_MESSAGES.INVALID_STATE);
      }
      request.oauthStateIntent = verification;
      return super.canActivate(context);
    }

    handleRequest<TUser>(error: unknown, user: TUser | false): TUser {
      if (error || !user) {
        throw new UnauthorizedException(OAUTH_ERROR_MESSAGES.LOGIN_FAILED);
      }
      return user;
    }
  }

  return mixin(OAuthCallbackGuard);
}

export const GoogleAuthGuard = createOAuthInitiateGuard(
  GOOGLE_STRATEGY_NAME,
  OAUTH_PROVIDER.GOOGLE,
);
export const GoogleLinkGuard = createOAuthLinkGuard(GOOGLE_STRATEGY_NAME, OAUTH_PROVIDER.GOOGLE);
export const GoogleCallbackGuard = createOAuthCallbackGuard(
  GOOGLE_STRATEGY_NAME,
  OAUTH_PROVIDER.GOOGLE,
);
export const YandexAuthGuard = createOAuthInitiateGuard(
  YANDEX_STRATEGY_NAME,
  OAUTH_PROVIDER.YANDEX,
);
export const YandexLinkGuard = createOAuthLinkGuard(YANDEX_STRATEGY_NAME, OAUTH_PROVIDER.YANDEX);
export const YandexCallbackGuard = createOAuthCallbackGuard(
  YANDEX_STRATEGY_NAME,
  OAUTH_PROVIDER.YANDEX,
);
